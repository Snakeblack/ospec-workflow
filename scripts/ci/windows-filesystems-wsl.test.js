"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validate } = require("./windows-filesystems-wsl.js");

function fixture() {
  const linux = "/tmp/native cli", win = "/mnt/d/windows cli";
  const mixed = { executable: linux + "/codex", windowsRequests: 0 };
  const volumes = ["NTFS", "ReFS"].map((name, i) => ({
    name, version: "Server 2025", root: i + "/dir", type: name, volume: "vol" + i,
    rows: ["lock", "stop", "transcript", "auto/stop-write", "auto/stop-rename", "auto/transcript-write", "auto/transcript-rename"]
      .map(id => ({ id, result: "pass" })),
  }));
  return [...volumes, { name: "WSL2", version: "Server 2025", system: "Ubuntu 24.04", volume: "ext2/ext3", root: "/tmp",
    list: "* Debian   Running   1\r\n  Ubuntu-24.04  Stopped   2\r\n", distro: "Ubuntu-24.04", kernel: "6.6-microsoft-standard-WSL2",
    rows: [
      { id: "windows-first", result: "pass", detail: { ...mixed, pathEnv: win + ":" + linux } },
      { id: "linux-first", result: "pass", detail: { ...mixed, pathEnv: linux + ":" + win } },
      { id: "windows-only", result: "pass", detail: { executable: null, windowsRequests: 0, pathEnv: win } },
    ] }];
}

test("cada entorno y caso es obligatorio una sola vez, incluso si pasan los demás", () => {
  const parts = fixture();
  for (const p of parts) {
    assert.ok(validate(parts.filter(q => q !== p)).includes(p.name + ": ausente"));
    assert.ok(validate([...parts, p]).includes(p.name + ": duplicado"));
    for (const row of [...p.rows]) {
      p.rows.splice(p.rows.indexOf(row), 1);
      assert.ok(validate(parts).includes(p.name + ": " + row.id + " ausente"));
      p.rows.push(row, row);
      assert.match(validate(parts).join(), /duplicado/);
      p.rows.pop();
      for (row.result of ["skip", "fail"]) assert.ok(validate(parts).join().includes(row.id + " " + row.result));
      row.result = "pass";
    }
  }
  assert.deepEqual(validate(parts), []);
});

test("distingue entorno ausente, volumen repetido, sustitución y simulación", () => {
  const reject = (change, pattern) => {
    const parts = fixture();
    change(parts[1], parts[2]);
    assert.match(validate(parts).join(), pattern);
  };
  reject(p => p.unavailable = "diskpart", /ReFS: entorno no disponible: diskpart/);
  reject(p => p.failure = "lector", /ReFS: fallido: lector/);
  reject(p => p.volume = "VOL0", /repetido/);
  reject(p => p.root = "0/dir", /repetido/);
  reject(p => p.type = "NTFS", /incorrecto/);
  reject((p, w) => w.list = "* Ubuntu-24.04 Running 1", /WSL2 real/);
  reject((p, w) => w.kernel = "linux", /WSL2 real/);
  reject((p, w) => w.rows[0].detail = w.rows[1].detail, /windows-first sin testigos/);
  reject((p, w) => w.rows[2].detail.windowsRequests++, /windows-only sin testigos/);
});
