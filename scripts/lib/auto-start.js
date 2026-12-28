"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { AutoError, processAlive, runDir } = require("./auto-run.js");
const { mkdirOspec } = require("./ospec-gitignore.js");

// Un directorio no vacío no se puede sustituir por rename. Publicamos juntos
// el bloqueo y su único dueño. Nunca se recupera por tiempo de espera.
const lock = root => path.join(root, ".ospec", "auto-start");
const entry = (dir, { id, pid }, state) => path.join(dir, `${id}.${pid}.${state}`);
const invalid = () => new AutoError("run-invalid", "cannot verify the start reservation", "inspect .ospec/auto-start");

function checkPending(pending) {
  if (fs.lstatSync(pending, { throwIfNoEntry: false })?.isDirectory()) return;
  if (fs.existsSync(pending.replace(/\.starting$/, ".stopping"))) {
    throw new AutoError("no-run", "start cancelled before admission", "start again with ospec auto start");
  }
  throw invalid();
}

function owner(root, alive) {
  const dir = lock(root);
  let entries;
  try {
    if (!fs.lstatSync(dir).isDirectory()) throw invalid();
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  if (!entries.length) return null;
  const match = /^(start-(\d{1,14})-[a-f0-9]{32})\.([1-9]\d{0,9})\.(starting|stopping|resuming)$/.exec(entries[0].name);
  if (entries.length !== 1 || !entries[0].isDirectory() || !match) throw invalid();
  const [, id, time, pid, state] = match;
  if (Number(pid) > 2147483647) throw invalid();
  return { id, created_at: new Date(Number(time)).toISOString(), pid: Number(pid), state, live: alive(Number(pid)) };
}

function reservation(root, id, alive = processAlive) {
  const current = owner(root, alive);
  if (!current || current.state === "resuming" || (id !== undefined && id !== current.id)) return null;
  return { id: current.id, created_at: current.created_at, pid: current.pid, status: current.live ? current.state : "interrupted" };
}

// Solo se retira la entrada con el identificador original. Otra reserva
// puede ocupar el directorio en cuanto se vacíe, incluso antes de rmdir.
function release(dir, token) {
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const state of token.state === "resuming" ? ["resuming"] : ["starting", "stopping"]) {
    const own = entry(dir, token, state);
    try {
      if (!fs.lstatSync(own).isDirectory()) throw invalid();
      try { fs.unlinkSync(path.join(own, "run.json")); } catch (error) { if (error.code !== "ENOENT") throw error; }
      fs.rmdirSync(own);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  removeEmpty(dir);
}

function removeEmpty(dir) {
  try { fs.rmdirSync(dir); } catch (error) {
    if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(error.code)) throw error;
  }
}

async function exclusive(root, { pid, alive, now }, state, action) {
  const dir = lock(root);
  const current = owner(root, alive);
  if (current?.live) throw new AutoError("run-active", "another conductor is starting or resuming", "check ospec auto status");
  if (current) release(dir, current);
  else removeEmpty(dir);
  mkdirOspec(path.dirname(dir));
  const token = { id: `start-${now().getTime()}-${crypto.randomBytes(16).toString("hex")}`, pid, state };
  const temp = fs.mkdtempSync(dir + "-");
  try {
    fs.mkdirSync(entry(temp, token, state));
    fs.renameSync(temp, dir);
  } catch (error) {
    release(temp, token);
    if (fs.existsSync(dir)) throw new AutoError("run-active", "another conductor reserved the start", "check ospec auto status");
    throw error;
  }
  try {
    return await action(entry(dir, token, state));
  } finally {
    release(dir, token);
  }
}

// stop y la admisión mueven la misma entrada. Una vez movida, el otro
// proceso no puede dar por hecha la operación ni afectar al siguiente inicio.
function stopReservation(root, id, alive) {
  const current = reservation(root, id, alive);
  if (!current) return null;
  if (current.status === "interrupted") {
    release(lock(root), current);
    return { reservation: { ...current, status: "stopped" }, stopping: false };
  }
  if (current.status === "starting") {
    try {
      fs.renameSync(entry(lock(root), current, "starting"), entry(lock(root), current, "stopping"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      if (reservation(root, current.id, alive)?.status !== "stopping") {
        throw new AutoError("run-not-active", "the reservation ended before stop", "check ospec auto status");
      }
    }
  }
  return { reservation: { ...current, status: "stopping" }, stopping: true };
}

function admit(root, pending, run) {
  checkPending(pending);
  const target = runDir(root, run.id);
  if (fs.existsSync(target)) throw new AutoError("run-active", `the automatic run ${run.id} already exists`, "wait a second and start again");
  try {
    fs.writeFileSync(path.join(pending, "run.json"), JSON.stringify(run, null, 2) + "\n", { flag: "wx", flush: true });
    mkdirOspec(path.dirname(target));
    fs.renameSync(pending, target);
  } catch (error) {
    if (error.code === "ENOENT") checkPending(pending);
    throw error;
  }
}

module.exports = { admit, checkPending, exclusive, reservation, stopReservation };
