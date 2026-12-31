"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { BEGIN, END, findBlock, upsertBlock } = require("./router-block.js");
const { nativeReceipt, opencodeConfigDir } = require("./opencode-config.js");

const hash = data => createHash("sha256").update(data).digest("hex");
// Only the opt-out can change without running setup.
const seal = manifest => hash(JSON.stringify({ ...manifest, declined: false }));

function read(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1) throw new Error("Ruta no segura: " + file);
  const bytes = fs.readFileSync(file);
  const text = bytes.toString();
  if (!Buffer.from(text).equals(bytes)) throw new Error("UTF-8 inválido: " + file);
  return text;
}

function installation(root, home) {
  const parse = text => {
    try { return JSON.parse(text); }
    catch { throw new Error("Manifiesto o recibo de OpenCode inválido"); }
  };
  const file = path.join(root, ".ospec-workflow-install.json");
  const raw = read(file);
  const manifest = parse(raw);
  if (manifest?.target !== "opencode" || !manifest.hashes) throw new Error("Ejecuta npm run setup:opencode para actualizar el manifiesto");
  const proof = nativeReceipt(root, fs, home);
  const record = read(proof);
  if (parse(record)?.installation !== seal(manifest)) throw new Error("Recibo de OpenCode ausente o distinto");
  return { file, raw, manifest, proof, record };
}

// Prepend so even trailing whitespace and a missing final newline survive.
function edit(text, previous, body) {
  const found = findBlock(text);
  if (text.split(BEGIN).length !== (found ? 2 : 1) || text.split(END).length !== (found ? 2 : 1)) {
    throw new Error("Marcadores ambiguos en AGENTS.md");
  }
  const lf = value => value.replace(/\r\n/g, "\n");
  const block = value => lf(upsertBlock("", value));
  const start = found?.start ?? Number(text.startsWith("\uFEFF"));
  const end = found ? found.end + (text.slice(found.end).match(/^\r?\n/)?.[0].length ?? 0) : start;
  const current = lf(text.slice(start, end));
  const state = !found ? "absent" : !previous ? "present" : current === block(previous) ? "current" : "modified";
  if (body === undefined) return state;
  if (state === "modified") throw new Error("Bloque de AGENTS.md modificado");
  const insert = body ? block(body).replaceAll("\n", text.includes("\r\n") ? "\r\n" : "\n") : "";
  return text.slice(0, start) + insert + text.slice(end);
}

function replace(file, before, after, metadata) {
  if (before === after) return;
  const tmp = file + "." + randomUUID();
  if (after !== null) fs.writeFileSync(tmp, after, { flag: "wx", mode: 0o600 });
  try {
    const previous = metadata ?? (before !== null && fs.lstatSync(file));
    if (previous && after !== null && process.platform !== "win32") {
      const current = fs.lstatSync(tmp);
      if (previous.uid !== current.uid || previous.gid !== current.gid) fs.chownSync(tmp, previous.uid, previous.gid);
      fs.chmodSync(tmp, previous.mode & 0o7777);
    }
    if (read(file) !== before) throw new Error("Edición concurrente de " + file);
    if (after === null) fs.unlinkSync(file);
    else fs.renameSync(tmp, file);
  } finally { if (after !== null) fs.rmSync(tmp, { force: true }); }
}

function router(sub) {
  const root = opencodeConfigDir();
  const stat = fs.lstatSync(root, { throwIfNoEntry: false });
  if (stat && (!stat.isDirectory() || path.dirname(root) === root)) throw new Error("Directorio no seguro");
  const agents = path.join(root, "AGENTS.md");
  const before = read(agents);
  const result = (text, manifest) => ({ router: sub, target: "opencode", path: agents,
    file: edit(text ?? "", manifest?.body), declined: manifest?.declined === true });
  let data;
  try { data = installation(root, require("node:os").homedir()); }
  catch (error) { if (sub === "status") return { ...result(before), warning: error.message }; throw error; }
  const { file, raw, manifest } = data;
  if (sub === "status") return result(before, manifest);
  if (!manifest.body) throw new Error("Falta el router de OpenCode");
  const next = edit(before ?? "", manifest.body, sub === "install" ? manifest.body : null);
  const after = !next && (!manifest.hadAgents || before === null) ? null : next;
  manifest.declined = sub === "off";
  const metadata = before !== null && fs.lstatSync(agents);
  replace(agents, before, after, metadata);
  try { replace(file, raw, JSON.stringify(manifest, null, 2) + "\n"); }
  catch (error) { replace(agents, after, before, metadata); throw error; }
  return result(after, manifest);
}

module.exports = { hash, seal, installation, edit, router };
