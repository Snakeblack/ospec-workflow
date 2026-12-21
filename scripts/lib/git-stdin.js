"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

// En Linux el sandbox puede impedir que el socket de spawnSync indique EOF.
// Las escrituras posicionales dejan el cursor del hijo al principio.
function withGitStdin(input, run) {
  if (input === undefined) return run({ stdio: ["ignore", "pipe", "pipe"] });
  if (process.platform !== "linux") return run({ input, stdio: ["pipe", "pipe", "pipe"] });

  const file = path.join(os.tmpdir(), "ospec-stdin-" + randomUUID());
  const fd = fs.openSync(file, "wx+", 0o600);
  try {
    fs.unlinkSync(file);
    const bytes = Buffer.from(input);
    for (let offset = 0; offset < bytes.length;) {
      const written = fs.writeSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!written) throw new Error("Cannot write Git stdin");
      offset += written;
    }
    return run({ stdio: [fd, "pipe", "pipe"] });
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = { withGitStdin };
