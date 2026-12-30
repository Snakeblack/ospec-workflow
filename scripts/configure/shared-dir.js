"use strict";

// Roadmap E0.4 (b): the generated orchestrator names its on-demand `_shared`
// handlers through SHARED_DIR_MARKER, because only the installer knows where
// `skills/_shared/` ends up (a home root, a custom --dest, a WSL Windows root,
// the VS Code dist tree, or a repository). Installers render the marker in the
// generated tree just before syncing it and restore it afterwards, so `dist/`
// stays deterministic and one build can serve several roots.

const fs = require("node:fs");
const path = require("node:path");
const { RUNTIME_DIR_MARKER, SHARED_DIR_MARKER } = require("../lib/target-transform.js");

// The `_shared` directory under an installed skills directory. A repository
// install keeps it relative to the repository root (the files are committed
// and shared); a global install gets an absolute path.
function sharedDirValue(skillsDir, { relative = false } = {}) {
  const dir = relative ? path.posix.join(String(skillsDir).split(path.sep).join("/"), "_shared") : path.resolve(skillsDir, "_shared");
  return dir.split(path.sep).join("/");
}

function renderSharedDir(rootDir, value, fsImpl = fs) {
  return renderMarker(rootDir, SHARED_DIR_MARKER, value, "shared directory", fsImpl);
}

// E1.6 (a): the IDD protocol runs the installed `ospec` CLI, so it names the
// directory that holds the runtime `scripts/` (the install root, except for
// Codex, which keeps it under ~/.codex/ospec-workflow). A Codex repository
// install (E1.14) names its own copy relative to the repository root, where
// the protocol runs `ospec`, so the committed files work on every clone.
function runtimeDirValue(dir, { relative = false, platform = process.platform } = {}) {
  const paths = platform === "win32" ? path.win32 : path.posix;
  return (relative ? String(dir) : paths.resolve(dir)).split(paths.sep).join("/");
}

// E1.45 (B5): the protocol names the CLI as one word, the shim beside the
// runtime: `bin/ospec.cmd` for a Windows install, which PowerShell, cmd and
// Git Bash all run, and `bin/ospec` elsewhere. Keep simple paths unquoted,
// since PowerShell runs a quoted path only after `&`.
const OSPEC_SHIM = "bin/ospec";

function ospecCliValue(dir, { platform = process.platform } = {}) {
  const shim = `${dir}/${OSPEC_SHIM}${platform === "win32" ? ".cmd" : ""}`;
  if (platform !== "win32" && /[^\p{L}\p{N} ./_:-]/u.test(shim)) {
    return "'" + shim.replaceAll("'", "'\\''") + "'";
  }
  return /\s/.test(shim) ? `"${shim}"` : shim;
}

function renderRuntimeDir(rootDir, value, fsImpl = fs, { platform = process.platform, permissionRoot = value } = {}) {
  const shim = `${RUNTIME_DIR_MARKER}/${OSPEC_SHIM}`;
  const agents = path.join(rootDir, ".opencode", "agents");
  return renderMarker(rootDir, RUNTIME_DIR_MARKER, value, "runtime directory", fsImpl, (content, file) => {
    if (path.dirname(file) === agents) {
      // An in-workspace global runtime is reachable even without external_directory.
      if (value !== ".") {
        content = content.replace(/^  edit: allow$/m, () =>
          '  edit: {"*":"allow","__OSPEC_RUNTIME_DIR__/*":"deny"}');
      }
      // The generated permission resources are JSON strings inside YAML.
      // A repository install needs no external access or absolute edit rule.
      content = content.replace(/^  (edit|external_directory): \{.*\}(\r?\n)/gm, (line, action, eol) => {
        const assets = "__OSPEC_AGENT_ASSETS__";
        if (!line.includes(RUNTIME_DIR_MARKER) && !line.includes(assets)) return line;
        if (value === ".") return action === "edit" ? "  edit: allow" + eol : "";
        const agent = path.basename(file, ".md");
        return line.replace(/__OSPEC_AGENT_ASSETS__|__OSPEC_RUNTIME_DIR__/g, (marker) =>
          JSON.stringify(marker === assets ? `${permissionRoot}/skills/${agent}/assets` : permissionRoot).slice(1, -1));
      });
      if (value === ".") content = content.split(`${RUNTIME_DIR_MARKER}/skills/`).join(".opencode/skills/");
    }
    return content.split(shim).join(ospecCliValue(value, { platform })).split(RUNTIME_DIR_MARKER).join(value);
  });
}

// `restore()` writes back the content this render read. When a file carries
// two markers (the SDD orchestrator names `_shared` and the runtime), the
// second render reads the first one's output: restore in reverse order.
function renderMarker(rootDir, marker, value, label, fsImpl, render = (content) => content.split(marker).join(value)) {
  if (typeof value !== "string" || value === "" || value.includes(marker)) {
    throw new Error(`invalid ${label} for ${marker}: ${JSON.stringify(value)}`);
  }
  const originals = [];
  for (const file of markerFiles(rootDir, marker, fsImpl)) {
    const content = fsImpl.readFileSync(file, "utf8");
    originals.push({ file, content });
    fsImpl.writeFileSync(file, render(content, file));
  }
  return {
    files: originals.map(({ file }) => file),
    restore() {
      for (const { file, content } of originals) fsImpl.writeFileSync(file, content);
    },
  };
}

// Text files only: the marker lives in Markdown and TOML agent files, never in
// the hook binaries the tree also carries.
function markerFiles(rootDir, marker, fsImpl) {
  const found = [];
  const visit = (dir) => {
    for (const entry of fsImpl.readdirSync(dir, { withFileTypes: true })) {
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(absolute);
      else if (entry.isFile() && /\.(md|toml)$/.test(entry.name) &&
        ((marker === RUNTIME_DIR_MARKER && dir === path.join(rootDir, ".opencode", "agents")) ||
         fsImpl.readFileSync(absolute, "utf8").includes(marker))) {
        found.push(absolute);
      }
    }
  };
  if (fsImpl.existsSync(rootDir)) visit(rootDir);
  return found.sort();
}

module.exports = { RUNTIME_DIR_MARKER, SHARED_DIR_MARKER, ospecCliValue, renderRuntimeDir, renderSharedDir, runtimeDirValue, sharedDirValue };
