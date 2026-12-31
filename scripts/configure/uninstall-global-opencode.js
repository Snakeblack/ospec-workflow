"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { opencodeConfigDir } = require("../lib/opencode-config.js");
const { installation, edit, hash } = require("../lib/opencode-router.js");
const { assertPathSafe, readSettingsFile, publishSettings } = require("./install-engine.js");
const { backupSettings, repoFileExists, mergeProjectJsonc } = require("./install-target.js");

function settings(before, { original, after, mcp }, name, proof) {
  if (hash(before.bytes) === after) {
    if (original === null) return undefined;
    if (original) {
      const copy = readSettingsFile(path.join(path.dirname(proof), original.backup));
      if (!copy || hash(copy.bytes) !== original.digest) throw new Error("Copia ausente o modificada de " + name);
      return copy.bytes;
    }
  }
  // An edit after setup wins. Never restore an older document over it.
  const text = before.bytes.toString();
  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  try {
    if (!Buffer.from(text).equals(before.bytes)) throw new Error();
    const raw = text.slice(bom.length);
    if (name.endsWith(".json")) JSON.parse(raw);
    return bom + mergeProjectJsonc(raw, doc => {
      const servers = { ...doc?.mcp?.servers };
      let changed = false;
      for (const [key, digest] of Object.entries(mcp?.servers ?? {})) {
        if (Object.hasOwn(servers, key) && hash(JSON.stringify(servers[key])) === digest) {
          delete servers[key];
          changed = true;
        }
      }
      return changed ? { ...doc, mcp: { ...doc.mcp, servers } } : doc;
    }, name);
  } catch { throw new Error("Configuración inválida en " + name); }
}

function uninstall(root = opencodeConfigDir(), home = require("node:os").homedir()) {
  assertPathSafe(root);
  const { manifest, file, raw, proof, record } = installation(root, home);
  const changes = [];
  function plan(name, update) {
    if (!repoFileExists(root, name, fs)) return;
    const target = path.join(root, name);
    const before = readSettingsFile(target);
    const content = update(before);
    if (content === undefined || !before.bytes.equals(Buffer.from(content))) {
      changes.push({ name, target, before, content });
    }
  }
  for (const [name, digest] of Object.entries(manifest.hashes)) {
    if (!manifest.files.includes(name)) throw new Error("Inventario incoherente");
    plan(name, before => {
      if (hash(before.bytes) !== digest) {
        console.error("Se conserva el archivo modificado:", name);
        return before.bytes;
      }
      if (name !== "models.yaml" || !manifest.modelsBackup) return undefined;
      const copy = readSettingsFile(path.join(root, "models.yaml.before-ospec"));
      if (!copy || hash(copy.bytes) !== manifest.modelsBackup) throw new Error("Copia de models.yaml alterada");
      return copy.bytes;
    });
  }
  for (const [name, config] of Object.entries(manifest.configs)) {
    plan(name, before => settings(before, config, name, proof));
  }
  if (manifest.body) plan("AGENTS.md", before => {
    const text = before.bytes.toString();
    if (!Buffer.from(text).equals(before.bytes)) throw new Error("UTF-8 inválido en AGENTS.md");
    return edit(text, manifest.body, null) || (manifest.hadAgents ? "" : undefined);
  });
  const inventory = readSettingsFile(file), receipt = readSettingsFile(proof);
  if (inventory.bytes.toString() !== raw || receipt.bytes.toString() !== record) throw new Error("Instalación concurrente");
  for (const { name, target, before } of changes) {
    if (Object.hasOwn(manifest.configs, name)) backupSettings(target, before, fs, home);
  }
  // Keep the manifest until the last file so an interrupted removal is retryable.
  for (const { name, target, before, content } of changes) {
    assertPathSafe(root, target);
    if (repoFileExists(root, name, fs)) publishSettings(target, before, content);
  }
  publishSettings(file, inventory, undefined);
  publishSettings(proof, receipt, undefined);
}

if (require.main === module) {
  try {
    if (process.argv.length > 2) throw new Error("Uso: npm run uninstall:opencode");
    uninstall();
    console.log("Ejecuta opencode reload.");
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { uninstall };
