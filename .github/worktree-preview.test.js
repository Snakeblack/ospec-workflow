"use strict";

const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { test } = require("node:test");

const localKeys = execFileSync("git", ["rev-parse", "--local-env-vars"], { encoding: "utf8" }).trim().split("\n");

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(tmpdir(), "preview test "));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, "repo");
  fs.mkdirSync(root);
  const env = { ...process.env, TMPDIR: temp };
  // A Git hook can otherwise redirect the fixture to the caller's index or tree.
  for (const key of localKeys) {
    if (key !== "GIT_CONFIG_COUNT") delete env[key];
  }
  const options = { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const git = (...args) => execFileSync("git", args, options).trimEnd();
  git("init", "--template=", "-q", "-b", "main");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "core.hooksPath", temp);
  const file = path.join(root, "file");
  fs.writeFileSync(file, "base");
  fs.writeFileSync(path.join(root, ".gitignore"), "out/\n");
  git("add", "file", ".gitignore");
  git("commit", "--no-gpg-sign", "-qm", "base");
  const head = git("rev-parse", "HEAD");
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "worktree-preview.js"), ...args], options);
  function ok(...args) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  function refuse(...args) {
    const result = run(...args);
    assert.equal(result.status, 1, result.stdout);
    return result.stderr;
  }
  return { temp, root, env, git, head, ok, refuse, add: () => JSON.parse(ok("add", head)) };
}

test("[platform:preview/head] HEAD exacto y privado sin hooks, ramas, cambios en el original ni poda global", t => {
  const { temp, root, git, head, ok, add } = fixture(t);
  const stale = path.join(temp, "stale");
  git("worktree", "add", "-q", "--detach", stale, head);
  fs.renameSync(stale, stale + "-moved");
  const before = git("worktree", "list", "--porcelain");
  const branches = git("branch", "--list");
  fs.writeFileSync(path.join(temp, "post-checkout"), "#!/bin/sh\ntouch ../hook\nexit 1\n", { mode: 0o755 });
  fs.writeFileSync(path.join(root, "file"), "local");
  const preview = add();
  const { dir, id, tree } = preview;
  assert.equal(preview.head, head);
  assert.equal(git("-C", dir, "rev-parse", "HEAD"), head);
  assert.equal(git("-C", dir, "rev-parse", "--abbrev-ref", "HEAD"), "HEAD");
  assert.equal(tree, git("rev-parse", "HEAD^{tree}"));
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  assert.equal(fs.readFileSync(path.join(dir, "file"), "utf8"), "base");
  assert.equal(fs.existsSync(path.join(temp, "hook")), false);
  ok("remove", id);
  assert.equal(fs.existsSync(dir), false);
  assert.equal(git("worktree", "list", "--porcelain"), before);
  assert.equal(git("branch", "--list"), branches);
  assert.equal(git("config", "core.hooksPath"), temp);
  assert.equal(fs.readFileSync(path.join(root, "file"), "utf8"), "local");
  git("commit", "--no-gpg-sign", "--allow-empty", "-qm", "merge");
  assert.notEqual(git("rev-parse", "HEAD"), head);
  assert.equal(git("--no-replace-objects", "rev-parse", "HEAD^{tree}"), tree);
  git("commit", "--no-gpg-sign", "-qam", "cambio de base");
  assert.notEqual(git("--no-replace-objects", "rev-parse", "HEAD^{tree}"), tree);
});

test("[platform:preview/arguments] rechaza otras revisiones, rutas y redirecciones antes del montaje", t => {
  const { env, git, root, head, refuse } = fixture(t);
  git("commit", "--no-gpg-sign", "--allow-empty", "-qm", "nuevo");
  const before = git("worktree", "list");
  for (const arg of [head, "HEAD", "--orphan", head.slice(0, 8)]) refuse("add", arg);
  refuse("remove", root);
  env.TMPDIR = root;
  const current = git("rev-parse", "HEAD");
  assert.match(refuse("add", current), /rutas/);
  env.GIT_INDEX_FILE = path.join(root, ".git/index");
  assert.match(refuse("add", current), /entorno/);
  assert.equal(git("worktree", "list"), before);
});

test("[platform:preview/files] conserva archivos ignorados, nuevos, ocultos al índice y preparados", t => {
  const { git, add, refuse } = fixture(t);
  const { id, dir } = add();
  const file = path.join(dir, "file");
  function preserve(target) {
    fs.writeFileSync(target, "work");
    refuse("remove", id);
    assert.equal(fs.readFileSync(target, "utf8"), "work");
  }
  const out = path.join(dir, "out");
  fs.mkdirSync(out);
  preserve(path.join(out, "ignored"));
  fs.unlinkSync(path.join(out, "ignored"));
  refuse("remove", id);
  fs.rmdirSync(out);
  preserve(path.join(dir, "new"));
  fs.unlinkSync(path.join(dir, "new"));
  git("-C", dir, "update-index", "--assume-unchanged", "file");
  preserve(file);
  git("-C", dir, "update-index", "--no-assume-unchanged", "file");
  git("-C", dir, "add", "file");
  fs.writeFileSync(file, "base");
  refuse("remove", id);
  assert.equal(git("-C", dir, "show", ":file"), "work");
});

test("[platform:preview/identity] conserva una rama, otro commit y un registro sustituido incluso al mismo SHA", t => {
  const { git, head, add, refuse } = fixture(t);
  const { id, dir } = add();
  git("-C", dir, "switch", "-qc", "local");
  refuse("remove", id);
  git("-C", dir, "switch", "-q", "--detach");
  git("-C", dir, "commit", "--no-gpg-sign", "--allow-empty", "-qm", "local");
  refuse("remove", id);
  const moved = dir + "-moved";
  git("worktree", "move", dir, moved);
  git("worktree", "add", "-q", "--detach", dir, head);
  refuse("remove", id);
  assert.equal(git("-C", dir, "rev-parse", "HEAD"), head);
  assert.notEqual(git("-C", moved, "rev-parse", "HEAD"), head);
});

test("[platform:preview/checkout] no monta enlaces ni ejecuta filtros de checkout", t => {
  const { root, git, refuse } = fixture(t);
  fs.writeFileSync(path.join(root, ".gitattributes"), "file filter=custom\n");
  git("add", ".gitattributes");
  git("commit", "--no-gpg-sign", "-qm", "atributos");
  git("config", "filter.custom.smudge", "exit 1");
  assert.match(refuse("add", git("rev-parse", "HEAD")), /filtros/);
  git("config", "--unset", "filter.custom.smudge");
  fs.symlinkSync(root, path.join(root, "link"));
  git("add", "link");
  git("commit", "--no-gpg-sign", "-qm", "enlace");
  assert.match(refuse("add", git("rev-parse", "HEAD")), /enlaces/);
  assert.equal(git("worktree", "list").split("\n").length, 1);
});

test("[platform:preview/permissions] no sigue una ruta sustituida ni retira una vista con permisos abiertos", t => {
  const { add, refuse, ok } = fixture(t);
  const { dir, id } = add();
  fs.chmodSync(dir, 0o755);
  assert.match(refuse("remove", id), /permisos/);
  fs.chmodSync(dir, 0o700);
  fs.renameSync(dir, dir + "-original");
  fs.symlinkSync(dir + "-original", dir);
  assert.match(refuse("remove", id), /registro/);
  assert.equal(fs.readFileSync(path.join(dir, "file"), "utf8"), "base");
  fs.unlinkSync(dir);
  fs.renameSync(dir + "-original", dir);
  ok("remove", id);
});

test("[platform:preview/metadata] conserva también el trabajo inesperado en el directorio administrativo", t => {
  const { git, add, refuse } = fixture(t);
  const { dir, id } = add();
  const notes = path.join(git("-C", dir, "rev-parse", "--absolute-git-dir"), "notes");
  fs.writeFileSync(notes, "pending");
  assert.match(refuse("remove", id), /distinta/);
  assert.equal(fs.readFileSync(notes, "utf8"), "pending");
});
