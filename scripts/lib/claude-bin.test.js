"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { isWindowsInteropPath, resolveBinFromPath, resolveClaudeBin } = require("./claude-bin.js");

function fakeFs(files) {
  const present = new Set(files);
  return {
    statSync(file) {
      if (!present.has(file)) {
        const error = new Error(`ENOENT: ${file}`);
        error.code = "ENOENT";
        throw error;
      }
      return { isFile: () => true };
    },
  };
}

test("WSL interop claude.exe is detected on linux and resolveClaudeBin prefers a native claude", () => {
  const interop = "/mnt/c/Users/dev/AppData/Roaming/npm/claude.exe";
  const native = "/usr/local/bin/claude";
  const pathEnv = "/mnt/c/Users/dev/AppData/Roaming/npm:/usr/local/bin";
  const fsImpl = fakeFs([interop, native]);

  assert.equal(resolveBinFromPath("claude", { platform: "linux", pathEnv, fsImpl }), interop);
  assert.equal(isWindowsInteropPath(interop, "linux"), true);
  assert.equal(resolveClaudeBin({ platform: "linux", pathEnv, env: {}, fsImpl }), native);

  const onlyInterop = fakeFs([interop]);
  assert.equal(
    resolveClaudeBin({ platform: "linux", pathEnv: "/mnt/c/Users/dev/AppData/Roaming/npm", env: {}, fsImpl: onlyInterop }),
    null,
  );
});
