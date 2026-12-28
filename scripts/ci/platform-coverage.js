"use strict";

const fs = require("node:fs");
const path = require("node:path");
const env = process.env;
const file = env.RUNNER_TEMP && path.join(env.RUNNER_TEMP, "platform.json");
const run = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
const shards = { linux: 1, darwin: 3, win32: 4 };
const targets = ["claude", "codex", "github-copilot", "vscode", "antigravity", "cursor", "opencode"];

function required(os) {
  return [
    "auto/stop-write", "auto/stop-rename", "auto/transcript-write", "auto/transcript-rename",
    ...targets.map(target => target + "/simulated"), "codex/cli-marketplace",
    ...(os === "linux" ? ["codex/mixed-path", "claude/cli-plugin", "claude/cli-mod",
      "preview/head", "preview/arguments", "preview/files", "preview/identity",
      "preview/checkout", "preview/permissions", "preview/metadata"] : []),
    ...(os === "win32" ? ["auto/descendant-abort-inherit", "auto/descendant-abort-ignore",
      "auto/descendant-timeout-inherit", "auto/descendant-timeout-ignore"] : ["auto/posix-graceful", "auto/posix-forced"]),
  ];
}

// Solo resultados TAP de primer nivel. Una directiva TODO tampoco acredita un caso.
function cases(tap) {
  const rows = [];
  for (const [, status, name, directive, reason] of tap.matchAll(/^(ok|not ok) \d+ - (.*?)(?: # (SKIP|TODO) ?(.*))?\r?$/gm)) {
    let id = /^(?:\[REQ-idd-031\] )?\[platform:([\w/-]+)\]/.exec(name)?.[1];
    if (name.startsWith("E2E: the real claude CLI validates the generated")) id = "claude/cli-plugin";
    if (name.startsWith("E2E: the real claude CLI validates the published")) id = "claude/cli-mod";
    if (name.startsWith("E2E: the real codex CLI is present")) id = "codex/cli-present";
    if (id) rows.push({ id, result: directive?.toLowerCase() || (status === "ok" ? "pass" : "fail"), reason });
  }
  return rows;
}

function partition(shard) {
  return { os: process.platform, arch: process.arch, shard, job: env.COVERAGE_JOB, rows: [], phases: [] };
}

function observer(shard) {
  const part = partition(shard ? `${shard.index}/${shard.total}` : "1/1");
  return (tap, summary) => {
    part.phases.push(summary);
    part.rows.push(...cases(tap));
    fs.writeFileSync(file, JSON.stringify(part));
  };
}

function report(parts, go = false) {
  const matrix = go ? { [process.platform]: 1 } : shards;
  const errors = [];
  const jobs = new Set();
  const lines = ["| Trabajo | Sistema | Arquitectura | Destino | Caso | Resultado | Motivo |", "|---|---|---|---|---|---|---|"];
  for (const [os, total] of Object.entries(matrix)) {
    const seen = new Map();
    for (let i = 1; i <= total; i++) {
      const shard = `${i}/${total}`;
      const matches = parts.filter(p => p.os === os && p.shard === shard);
      if (matches.length !== 1) {
        errors.push(`${os} ${shard}: ${matches.length ? "partición duplicada" : "falta la partición"}`);
        continue;
      }
      const { arch, job, rows, phases } = matches[0];
      if (!arch || !/^[1-9]\d*$/.test(job)) errors.push(`${os} ${shard}: falta arquitectura o trabajo`);
      if (jobs.has(job)) errors.push(`${os} ${shard}: trabajo repetido`);
      jobs.add(job);
      if (!go && (phases?.length !== 2 || phases.some(p => !p?.tests || p.fail))) errors.push(`${os} ${shard}: fases incompletas o fallidas`);
      const link = `[${shard}](${run}/job/${job})`;
      if (!rows.length) lines.push(`| ${link} | ${os} | ${arch} | — | Sin casos críticos | — | — |`);
      for (const { id, result, reason } of rows) {
        if (seen.has(id)) errors.push(`${os} ${id}: duplicado`);
        seen.set(id, result);
        const why = reason || (result === "skip" ? "sin motivo" : "—");
        lines.push(`| ${link} | ${os} | ${arch} | ${id.replace("/", " | ")} | ${result} | ${why} |`);
      }
    }
    const mandatory = go ? new Set([...goCases(os), ...seen.keys()]) : required(os);
    for (const id of mandatory) {
      if (seen.get(id) !== "pass") errors.push(`${os} ${id}: ${seen.get(id) || "ausente"}`);
    }
  }
  if (parts.length > Object.values(matrix).reduce((a, b) => a + b)) errors.push("Sobran particiones");
  return { errors, markdown: [...lines, "", ...errors.map(error => "- " + error), ""].join("\n") };
}

const goCases = os => [
  "hooks/TestValidatePath_" + (os === "win32" ? "Windows" : "Posix"),
  "store/TestWriteFileAtomicRetriesARefusedRename",
  "store/TestWriteFileAtomicKeepsTheOldContentWhenEveryRenameIsRefused",
  "store/TestWriteFileAtomicConcurrentWritersOfOneFile",
];

function goRows(events, os) {
  const rows = [];
  const mandatory = goCases(os);
  const reasons = new Map();
  for (const { Action, Test, Package, Output } of events) {
    if (Output) process.stdout.write(Output);
    if (!Test || !Package?.includes("/internal/")) continue;
    const id = Package.split("/internal/").at(-1) + "/" + Test;
    if (!mandatory.some(name => id === name || id.startsWith(name + "/"))) continue;
    if (Output && !/^\s*(---|===)/.test(Output)) reasons.set(id, Output.trim());
    if (["pass", "fail", "skip"].includes(Action)) rows.push({ id, result: Action, reason: Action === "skip" ? reasons.get(id) : undefined });
  }
  return rows;
}

function readParts(dir) {
  const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  return names.map(name => JSON.parse(fs.readFileSync(path.join(dir, name, "platform.json"), "utf8")));
}

function main(mode) {
  if (mode === "smoke") {
    const part = JSON.parse(fs.readFileSync(file, "utf8"));
    const outcome = process.argv[3];
    part.rows.push({ id: "codex/cli-marketplace", result: { success: "pass", skipped: "skip" }[outcome] || "fail",
      reason: outcome === "skipped" ? "no se ejecutó el paso de Marketplace" : undefined });
    return fs.writeFileSync(file, JSON.stringify(part));
  }
  let result;
  if (mode === "go") {
    const part = partition("1/1");
    part.rows = goRows(fs.readFileSync(0, "utf8").trim().split(/\r?\n/).map(JSON.parse), part.os);
    result = report([part], true);
  } else {
    result = report(readParts(path.join(env.RUNNER_TEMP, "parts")));
  }
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, result.markdown);
  if (result.errors.length) throw new Error(result.errors.join("\n"));
}

module.exports = { observer, cases, report, required, goRows, readParts };
if (require.main === module) main(process.argv[2]);
