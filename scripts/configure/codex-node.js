"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");

function packNode(dir, platform, binary, license) {
  if (!/^(?:linux|darwin|win32)-(?:x64|arm64)$/.test(platform)) throw new Error("Unsupported platform");
  const source = fs.readFileSync(binary);
  const win = platform.startsWith("win32");
  const packed = win ? source : zlib.gzipSync(source, { level: 6 });
  if (packed.length >= 100 * 1024 * 1024) throw new Error("Node runtime exceeds GitHub's file limit");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, win ? "node.exe" : `node-${platform}.gz`);
  fs.writeFileSync(file, packed, { mode: 0o755 });
  if (!win) fs.writeFileSync(file + ".sha256", crypto.createHash("sha256").update(source).digest("hex") + "\n");
  fs.copyFileSync(license, path.join(dir, "NODE-LICENSE"));
}

if (require.main === module) packNode(...process.argv.slice(2));
module.exports = { packNode };
