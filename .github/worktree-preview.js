"use strict";

const { execFileSync } = require("node:child_process");
const { createHash, randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");

const root = process.cwd();
const env = { ...process.env, GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1", GIT_LFS_SKIP_SMUDGE: "1" };
function git(cwd, ...args) {
  return execFileSync("git", ["--no-replace-objects", "--no-optional-locks", "-c", "core.fsmonitor=false",
    "-c", "submodule.recurse=false", "-c", "filter.lfs.process=", "-c", "filter.lfs.smudge=",
    "-c", "filter.lfs.clean=", "-c", "filter.lfs.required=false", ...args],
    { cwd, env, encoding: "utf8", maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).replace(/\n$/, "");
}

function requireSafe(ok, reason) {
  if (!ok) throw Error(reason);
}

// Git puede omitir archivos ignorados, directorios vacíos o cambios con assume-unchanged.
function fingerprint(dir, exclude) {
  const hash = createHash("sha256");
  function visit(base) {
    for (const name of fs.readdirSync(base).sort()) {
      const file = path.join(base, name);
      if (file === exclude) continue;
      const stat = fs.lstatSync(file);
      requireSafe(stat.isDirectory() || stat.isFile(), file);
      hash.update(JSON.stringify([path.relative(dir, file), stat.mode, stat.isFile() ? stat.size : 0]));
      if (stat.isDirectory()) visit(file);
      else hash.update(fs.readFileSync(file));
    }
  }
  visit(dir);
  return hash.digest("hex");
}

function inspect(dir, admin, head) {
  const dot = path.join(dir, ".git");
  const read = file => {
    requireSafe(fs.lstatSync(file).isFile(), file);
    return fs.readFileSync(file, "utf8").replace(/\n$/, "");
  };
  requireSafe(fs.realpathSync(dir) === dir && fs.realpathSync(admin) === admin &&
    read(dot) === `gitdir: ${admin}` && read(path.join(admin, "gitdir")) === dot &&
    path.resolve(admin, read(path.join(admin, "commondir"))) === path.join(root, ".git") &&
    read(path.join(admin, "HEAD")) === head && git(dir, "rev-parse", "--show-toplevel") === dir &&
    git(dir, "rev-parse", "--absolute-git-dir") === admin, "registro o HEAD distinto");
  const stat = fs.statSync(dir, { bigint: true });
  requireSafe(stat.uid === BigInt(process.getuid()) && (stat.mode & 0o777n) === 0o700n, "permisos");
  requireSafe(!git(dir, "status", "--porcelain", "--ignored", "-uall"), "vista con cambios");
  // Git también retira el directorio administrativo (índice, reflog y operaciones pendientes).
  return {
    dir, head, tree: git(dir, "rev-parse", "HEAD^{tree}"), inode: String(stat.ino),
    hash: fingerprint(dir), metadata: fingerprint(admin, path.join(admin, "ospec-preview.json")),
  };
}

function main(action, arg, ...extra) {
  const adding = action === "add";
  requireSafe(!extra.length && (adding ? /^[a-f0-9]{40}$/.test(arg) :
    action === "remove" && /^[a-f0-9]{32}$/.test(arg)), "add <sha> | remove <id>");
  requireSafe(process.platform === "linux" && !git(root, "rev-parse", "--local-env-vars")
    .split("\n").some(key => key in env && key !== "GIT_CONFIG_COUNT"), "entorno Git");
  const tmp = fs.realpathSync(tmpdir());
  const registered = git(root, "worktree", "list", "--porcelain", "-z").split("\0")
    .filter(field => field.startsWith("worktree ")).map(field => field.slice(9));
  requireSafe(git(root, "rev-parse", "--show-toplevel") === root &&
    git(root, "rev-parse", "--absolute-git-dir") === path.join(root, ".git") &&
    registered.includes(root) && !registered.some(dir => tmp === dir || tmp.startsWith(dir + "/")), "rutas");
  requireSafe(!git(root, "config", "--name-only", "--list", "-z").split("\0")
    .some(key => /^filter\..*\.(process|smudge|clean)$/.test(key) &&
      !/^filter\.lfs\.[^.]+$/.test(key)), "filtros externos");

  const id = adding ? randomBytes(16).toString("hex") : arg;
  const name = "ospec-preview-" + id;
  const dir = path.join(tmp, name);
  const admin = path.join(root, ".git", "worktrees", name);
  const receipt = path.join(admin, "ospec-preview.json");
  if (adding) {
    requireSafe(git(root, "rev-parse", "HEAD") === arg, "el SHA de la PR difiere de HEAD");
    requireSafe(git(root, "ls-tree", "-rz", arg).split("\0")
      .every(entry => !entry || entry.startsWith("100")), "enlaces o submódulos");
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeSync(2, `Vista ${dir} (id ${id})\n`);
    git(root, "-c", "core.hooksPath=/dev/null", "-c", "worktree.useRelativePaths=false",
      "worktree", "add", "--detach", dir, arg);
    const record = inspect(dir, admin, arg);
    fs.writeFileSync(receipt, JSON.stringify(record), { flag: "wx", mode: 0o600 });
    fs.writeSync(1, JSON.stringify({ id, dir, head: arg, tree: record.tree }) + "\n");
    return;
  }

  requireSafe(registered.filter(item => item === dir).length === 1 &&
    fs.realpathSync(receipt) === receipt && fs.statSync(receipt).isFile(), "registro");
  const saved = fs.readFileSync(receipt, "utf8");
  const { head } = JSON.parse(saved);
  requireSafe(/^[a-f0-9]{40}$/.test(head) && JSON.stringify(inspect(dir, admin, head)) === saved,
    "vista distinta del montaje");
  git(root, "worktree", "remove", dir);
}

try {
  main(...process.argv.slice(2));
} catch (error) {
  fs.writeSync(2, error.message + "\n");
  process.exitCode = 1;
}
