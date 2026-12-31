"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { AutoError, activeRun, listRunIds, readRun, processAlive, runDir } = require("./auto-run.js");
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

// El fichero .git por sí solo no autoriza escrituras fuera del árbol.
// Exigimos la disposición normal de Git y el enlace de vuelta del registro.
function repository(root) {
  const local = path.join(root, ".git");
  const info = fs.lstatSync(local, { throwIfNoEntry: false });
  if (!info) return null;
  const read = file => {
    if (!fs.lstatSync(file).isFile()) throw invalid();
    return fs.readFileSync(file, "utf8").replace(/\r?\n$/, "");
  };
  if (process.env.GIT_COMMON_DIR || process.env.GIT_DIR || process.env.GIT_WORK_TREE) throw invalid();
  let common = local, admin = local;
  if (!info.isDirectory()) {
    const link = /^gitdir: (.+)$/.exec(read(local));
    if (!link) throw invalid();
    admin = path.resolve(root, link[1]);
    const registry = path.dirname(admin);
    common = path.dirname(registry);
    if (path.basename(registry) !== "worktrees" || path.basename(common) !== ".git" ||
        fs.realpathSync(admin) !== admin ||
        path.resolve(admin, read(path.join(admin, "commondir"))) !== common ||
        path.resolve(admin, read(path.join(admin, "gitdir"))) !== local) throw invalid();
  }
  if (fs.lstatSync(path.join(common, "commondir"), { throwIfNoEntry: false }) ||
      !fs.lstatSync(path.join(common, "objects")).isDirectory() ||
      !fs.lstatSync(path.join(common, "HEAD")).isFile()) throw invalid();
  const git = require("node:child_process").spawnSync("git", [
    "rev-parse", "--path-format=absolute", "--git-common-dir", "--git-dir", "--show-toplevel"
  ], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  if (git.status !== 0 || git.stdout !== [common, admin, root, ""].map(p => p.split(path.sep).join("/")).join("\n")) throw invalid();
  return path.join(common, "ospec-auto");
}

const digest = value => crypto.createHash("sha256").update(value).digest("hex");
const busy = () => new AutoError("run-active", "repository reserved by another conductor", "check auto status in the owning checkout");

// La identidad incluye el ámbito de visibilidad de los PID. En otro ámbito
// ni siquiera se consulta el PID. Solo ESRCH en el mismo permite recuperar.
function identity(root) {
  const scope = process.platform === "linux"
    ? [fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8"), fs.readlinkSync("/proc/self/ns/pid")]
    : [];
  const { dev, ino } = fs.statSync(root);
  return digest(JSON.stringify([root, dev, ino, require("node:os").hostname(), ...scope]));
}

function acquire(dir, key, root) {
  const name = key + "." + process.pid + "." + crypto.randomBytes(16).toString("hex");
  const target = path.join(dir, name);
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })) {
    const temp = fs.mkdtempSync(dir + "-");
    fs.mkdirSync(path.join(temp, name));
    try {
      fs.renameSync(temp, dir);
      return target;
    } catch (error) {
      fs.rmdirSync(path.join(temp, name));
      fs.rmdirSync(temp);
      throw busy();
    }
  }
  if (!fs.lstatSync(dir).isDirectory()) throw invalid();
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const match = /^([a-f0-9]{64})\.([1-9]\d{0,9}|0)\.[a-f0-9]{32}(?:\.([a-f0-9]{64}))?$/.exec(entries[0]?.name);
  if (entries.length !== 1 || !entries[0].isDirectory() || !match) throw invalid();
  if (match[1] !== key) throw busy();
  const pid = Number(match[2]);
  if (pid > 2147483647 || Boolean(pid) === Boolean(match[3])) throw invalid();
  if (pid) {
    let gone = false;
    try { process.kill(pid, 0); }
    catch (error) { gone = error.code === "ESRCH"; }
    if (!gone) throw busy();
  } else {
    const id = listRunIds(root).find(id => digest(id) === match[3]);
    if (!id) throw invalid();
    readRun(root, id);
  }
  // Dos recuperaciones del mismo dueño compiten por una entrada irrepetible.
  try { fs.renameSync(path.join(dir, entries[0].name), target); }
  catch { throw busy(); }
  return target;
}

async function repositoryRun(options, action) {
  const root = fs.realpathSync(options.root);
  let dir;
  try { dir = repository(root); } catch { throw invalid(); }
  if (!dir && options.deps?.git) return action(options);
  if (!dir) throw invalid();
  for (const local of [".ospec", ".ospec/auto"]) {
    const info = fs.lstatSync(path.join(root, local), { throwIfNoEntry: false });
    if (info && !info.isDirectory()) throw invalid();
  }
  const key = identity(root);
  const own = acquire(dir, key, root);
  function verifyOwner() {
    if (repository(root) !== dir || !fs.lstatSync(dir).isDirectory() ||
        !fs.lstatSync(own, { throwIfNoEntry: false })?.isDirectory() ||
        fs.readdirSync(dir).length !== 1) throw invalid();
  }
  try {
    verifyOwner();
    for (const id of listRunIds(root)) readRun(root, id);
    return await action({ ...options, deps: { ...options.deps, verifyOwner } });
  } finally {
    verifyOwner();
    for (const id of listRunIds(root)) readRun(root, id);
    const run = activeRun(root, options.deps?.alive);
    if (run) {
      fs.renameSync(own, path.join(dir, key + ".0." + crypto.randomBytes(16).toString("hex") + "." + digest(run.id)));
    } else {
      fs.rmdirSync(own);
      removeEmpty(dir);
    }
  }
}

module.exports = { admit, checkPending, exclusive, repositoryRun, reservation, stopReservation };
