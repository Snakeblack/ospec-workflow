"use strict";

// Where the claude CLI is: the first `claude` on the PATH that is not a
// Windows binary reached through WSL, else the WinGet install on Windows. The
// generator, the checks and the automatic run of `ospec auto` share it, and it
// ships in the runtime of every target.

const fs = require("node:fs");
const path = require("node:path");

function resolveWinGetClaudeBin(packagesDir, fsImpl = fs) {
  try {
    for (const entry of fsImpl.readdirSync(packagesDir)) {
      if (entry.startsWith("Anthropic.ClaudeCode")) {
        const fullPath = path.win32.join(packagesDir, entry, "claude.exe");
        if (fsImpl.existsSync(fullPath)) {
          return fullPath;
        }
      }
    }
  } catch {
    // ignore read/access errors
  }
  return null;
}

function resolveBinFromPath(binName, { platform = process.platform, pathEnv = process.env.PATH || "", fsImpl = fs, accept = null } = {}) {
  const pathImpl = platform === "win32" ? path.win32 : path.posix;
  const delimiter = platform === "win32" ? ";" : ":";
  // On linux, WSL exposes Windows binaries as .exe on the interop mount: find
  // them so resolveClaudeBin can reject them and look for a native binary.
  const extensions = platform === "win32" ? [".exe", ".cmd", ".bat", ""] : ["", ".exe"];

  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    for (const ext of extensions) {
      const fullPath = pathImpl.join(dir, binName + ext);
      try {
        const stat = fsImpl.statSync(fullPath);
        if (stat.isFile() && (!accept || accept(fullPath))) {
          return fullPath;
        }
      } catch {
        // ignore access/existence errors
      }
    }
  }
  return null;
}

// A /mnt/<drive>/ path on linux is a Windows binary reached through the WSL
// interop mount. It may start, but it reinterprets POSIX paths (a /tmp/...
// argument becomes a path on a Windows drive), so it can never consume the
// POSIX output dirs we generate. Treat it as unusable.
function isWindowsInteropPath(p, platform = process.platform) {
  return platform === "linux" && /^\/mnt\/[a-z]\//.test(p);
}

function resolveClaudeBin({ platform = process.platform, pathEnv = process.env.PATH || "", env = process.env, fsImpl = fs } = {}) {
  const resolved = resolveBinFromPath("claude", {
    platform,
    pathEnv,
    fsImpl,
    accept: (candidate) => !isWindowsInteropPath(candidate, platform),
  });
  if (resolved) {
    return resolved;
  }

  // Fallback: check WinGet packages folder in LocalAppData on Windows
  if (platform === "win32" && env.LOCALAPPDATA) {
    const packagesDir = path.win32.join(env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages");
    if (fsImpl.existsSync(packagesDir)) {
      return resolveWinGetClaudeBin(packagesDir, fsImpl);
    }
  }

  return null;
}

module.exports = { isWindowsInteropPath, resolveBinFromPath, resolveClaudeBin, resolveWinGetClaudeBin };
