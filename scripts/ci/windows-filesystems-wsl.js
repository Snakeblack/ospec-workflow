"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const { join } = require("node:path");
const { execFileSync } = require("node:child_process");
const { stripVTControlCharacters } = require("node:util");
const { volumeCases } = require("./windows-native.js");

const volumes = ["NTFS", "ReFS"];
const environments = [...volumes, "WSL2"];
const env = process.env;

function validate(parts) {
  const errors = [];
  for (const name of environments) {
    const matches = parts.filter(p => p.name === name);
    if (matches.length !== 1) {
      errors.push(name + (matches.length ? ": duplicado" : ": ausente"));
      continue;
    }
    const p = matches[0];
    const fail = why => errors.push(name + ": " + why);
    if (p.unavailable) { fail("entorno no disponible: " + p.unavailable); continue; }
    if (p.failure) fail("fallido: " + p.failure);
    if (!p.version || !p.root || !p.volume) fail("faltan datos del entorno");
    if (name === "WSL2") {
      if (!p.system || !p.distro || v2(p.list) !== p.distro || !/microsoft.*WSL2\b/i.test(p.kernel)) fail("falta WSL2 real");
    } else {
      if (p.type !== name) fail("volumen incorrecto: " + p.type);
      if (parts.some(q => q !== p && volumes.includes(q.name) &&
        (q.volume?.toLowerCase() === p.volume?.toLowerCase() || q.root?.toLowerCase() === p.root?.toLowerCase()))) fail("volumen o directorio repetido");
    }
    const required = name === "WSL2" ? ["windows-first", "linux-first", "windows-only"] :
      ["lock", "stop", "transcript", "auto/stop-write", "auto/stop-rename", "auto/transcript-write", "auto/transcript-rename"];
    const rows = p.rows || [];
    for (const id of required) if (!rows.some(row => row.id === id)) fail(id + " ausente");
    for (const { id, result, detail, reason } of rows) {
      if (!required.includes(id) || rows.filter(row => row.id === id).length !== 1) fail(id + " inesperado o duplicado");
      if (result !== "pass") fail(id + " " + result + ": " + (reason || detail || "sin motivo"));
      else if (name === "WSL2") {
        const dirs = detail?.pathEnv?.split(":") || [];
        const [win, linux] = id === "linux-first" ? dirs.reverse() : dirs;
        if (!/^\/mnt\/[a-z]\/.* /.test(win) || detail?.windowsRequests !== 0 ||
            (id === "windows-only" ? dirs.length !== 1 || detail.executable !== null :
              dirs.length !== 2 || !/^\/tmp\/.* /.test(linux) || detail.executable !== linux + "/codex")) fail(id + " sin testigos válidos");
      }
    }
  }
  if (parts.some(p => !environments.includes(p.name))) errors.push("entorno inesperado");
  return errors;
}

function run(bin, ...args) {
  try {
    return execFileSync(bin, args, { timeout: 240000, encoding: "utf8", maxBuffer: 8 << 20,
      env: { ...env, WSL_UTF8: "1" } }).replaceAll("\0", "").trim();
  } catch (error) {
    // WSL también comunica errores por stdout.
    throw new Error((error.message + "\n" + (error.stdout || "").slice(-2000)).replaceAll("\0", "").trim());
  }
}

function volume(p) {
  const info = run("pwsh", "-NoProfile", "-Command", `
    $ErrorActionPreference = 'Stop'
    function Find-Volume { Get-Volume | Where-Object { $_.DriveLetter -and $_.FileSystem -eq '${p.name}' } | Select-Object -First 1 }
    $v = Find-Volume
    if (!$v -and '${p.name}' -eq 'ReFS') {
      $disk = Join-Path $env:RUNNER_TEMP "$([guid]::NewGuid()).vhdx"
      $script = "$disk.txt"
      @(('create vdisk file="{0}" maximum=20480 type=expandable' -f $disk), ('select vdisk file="{0}"' -f $disk),
        "attach vdisk", "create partition primary", "format fs=refs quick", "assign") | Set-Content $script
      $log = diskpart /s $script
      if ($LASTEXITCODE) { throw "diskpart: $log" }
      $v = Find-Volume
    }
    if (!$v) { throw 'Falta un volumen ${p.name} con letra' }
    $dir = New-Item -ItemType Directory -Path "$($v.DriveLetter):\\ospec $([guid]::NewGuid())"
    $probe = New-Item -ItemType File -Path (Join-Path $dir.FullName 'probe')
    $real = Get-Volume -FilePath $probe.FullName
    @{root=$dir.FullName; volume=$real.UniqueId; type=$real.FileSystem} | ConvertTo-Json -Compress`);
  Object.assign(p, JSON.parse(info));
  assert.ok(p.root && p.volume && p.type === p.name, "Get-Volume: " + info);
  return () => volumeCases(p.root);
}

function v2(list) {
  return /^\s*\*?\s*([\w.-]+)[ \t]+\S+[ \t]+2[ \t]*\r?$/m.exec(list)?.[1];
}

function wsl(p) {
  const list = () => stripVTControlCharacters(run("wsl.exe", "--list", "--verbose"));
  try { p.list = list() || list(); } catch { p.list = ""; }
  if (!v2(p.list)) {
    run("wsl.exe", "--install", "-d", "Ubuntu-24.04", "--web-download", "--no-launch");
    p.list = list() || list();
  }
  p.distro = v2(p.list);
  assert.ok(p.distro, "wsl --list --verbose: falta una distribución v2");
  const linux = (...args) => run("wsl.exe", "-d", p.distro, "-u", "root", "--exec", ...args);
  try { p.kernel = linux("uname", "-r"); }
  catch (error) { throw new Error("virtualización anidada sin verificar: " + error.message); }
  assert.match(p.kernel, /microsoft.*WSL2\b/i, "virtualización anidada: no arrancó el kernel WSL2");
  p.volume = linux("stat", "-f", "-c", "%T", "/tmp");
  p.root = "/tmp";
  p.system = linux("cat", "/etc/os-release");
  const win = fs.mkdtempSync(join(env.RUNNER_TEMP, "windows cli "));
  const mount = linux("wslpath", "-u", win);
  const node = `node-${process.version}-linux-x64`, tar = node + ".tar.gz";
  const url = "https://nodejs.org/dist/" + process.version;
  run("curl.exe", "-fsSL", url + "/" + tar, "-o", join(win, tar));
  const digest = linux("sha256sum", mount + "/" + tar).split(" ")[0];
  assert.ok(run("curl.exe", "-fsSL", url + "/SHASUMS256.txt").split(/\r?\n/).includes(digest + "  " + tar), "SHA-256 de Node para WSL");
  linux("tar", "-xzf", mount + "/" + tar, "-C", "/tmp");
  const source = join(win, "Witness.cs");
  fs.writeFileSync(source, `using System; using System.IO;
    class Witness { static void Main(string[] args) {
      File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "requests"), args.Length > 0 ? args[0] : Console.In.ReadToEnd());
    }}`);
  run(join(env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe"), "/out:" + join(win, "codex.exe"), source);
  linux(mount + "/codex.exe", "control");
  assert.equal(fs.readFileSync(join(win, "requests"), "utf8"), "control", "interop WSL");
  return () => ({ rows: JSON.parse(linux(`/tmp/${node}/bin/node`, "scripts/ci/windows-native.js", mount)) });
}

async function main() {
  assert.ok(process.platform === "win32" && env.GITHUB_ACTIONS === "true" && env.RUNNER_ENVIRONMENT === "github-hosted");
  const parts = [];
  for (const name of environments) {
    const p = { name, version: os.version() + " " + os.release() };
    parts.push(p);
    let execute;
    try { execute = name === "WSL2" ? wsl(p) : volume(p); }
    catch (error) { p.unavailable = error.message; continue; }
    try { Object.assign(p, await execute()); }
    catch (error) { p.failure = error.message; }
  }
  const errors = validate(parts);
  for (const p of parts) {
    p.status = p.unavailable ? "entorno no disponible" : errors.some(e => e.startsWith(p.name + ":")) ? "fallido" : "aprobado";
  }
  const json = JSON.stringify({ commit: env.GITHUB_SHA, parts, errors }, null, 2);
  fs.writeFileSync(join(env.RUNNER_TEMP, "windows-native.json"), json);
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, "### Windows y WSL2\n\n```json\n" + json + "\n```\n");
  if (errors.length) process.exitCode = 1;
}

module.exports = { validate };
if (require.main === module) main();
