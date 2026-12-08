#!/usr/bin/env node
"use strict";

// Session context report (roadmap E1.128): what filled the context window of
// one or more Claude Code sessions, by origin, read from their transcripts.
//   node scripts/measure-session-context.js <transcript.jsonl>...          one row per session
//   node scripts/measure-session-context.js <transcript.jsonl>... --json   every origin by name
// It only prints. A transcript holds private content: the report carries
// figures and the names of skills, hooks, tools and ospec subcommands.

const fs = require("node:fs");
const path = require("node:path");
const { GROUPS, SCHEMA, measureSession, ospecUnits, parseTranscript } = require("./lib/session-context.js");

const USAGE = "usage: node scripts/measure-session-context.js <transcript.jsonl>... [--json]";

function thousands(tokens) {
  return `${(tokens / 1000).toFixed(1)}k`;
}

function cell(tokens, peak) {
  return tokens ? `${thousands(tokens)} ${Math.round(100 * tokens / peak)}%` : "-";
}

function align(rows) {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => String(row[column] ?? "").length)));
  return rows.map((row) => row.map((value, column) => String(value ?? "").padEnd(widths[column])).join("  ").trimEnd()).join("\n");
}

// Shares are of the session's peak; with a drop they add up to more than 100%.
function table(report) {
  const rows = [["session", "model", "calls", "first call", "peak", "final", "drops", ...GROUPS.map((group) => group.replace("_", " ")), "ospec"]];
  for (const session of report.sessions) {
    if (!session.calls) {
      rows.push([session.session, "no API calls"]);
      continue;
    }
    rows.push([
      session.session, session.models.join(","), String(session.calls), thousands(session.first_call_tokens), thousands(session.peak_tokens),
      thousands(session.final_tokens), String(session.drops), ...GROUPS.map((group) => cell(session.groups[group], session.peak_tokens)),
      cell(session.ospec.tokens, session.peak_tokens),
    ]);
  }
  const units = report.ospec_units.map((unit) => [`${unit.group} ${unit.name}`, String(unit.count), thousands(unit.tokens), String(unit.tokens_per_unit)]);
  if (!units.length) return align(rows);
  return `${align(rows)}\n\n${align([["ospec origin", "count", "tokens", "tokens per unit"], ...units])}`;
}

function main(argv, { stdout = process.stdout, stderr = process.stderr } = {}) {
  const files = argv.filter((arg) => !arg.startsWith("--"));
  const unknown = argv.find((arg) => arg.startsWith("--") && arg !== "--json");
  if (unknown || !files.length) {
    stderr.write(`usage: ${unknown ? `unknown option ${unknown}` : "a transcript is required"}\n${USAGE}\n`);
    return 2;
  }
  const sessions = [];
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch (error) {
      stderr.write(`cannot read ${file}: ${error.code || error.message}\n`);
      continue;
    }
    const { entries, skipped } = parseTranscript(text);
    if (skipped) stderr.write(`${file}: skipped ${skipped} line(s) that are not JSON\n`);
    const measured = measureSession(entries);
    if (!measured) stderr.write(`${file}: no API call with usage\n`);
    sessions.push({ session: path.basename(file, ".jsonl"), file, skipped_lines: skipped, ...(measured || { calls: 0 }) });
  }
  const measured = sessions.filter((session) => session.calls);
  if (!measured.length) return 1;
  const report = { schema: SCHEMA, sessions, ospec_units: ospecUnits(measured) };
  stdout.write(`${argv.includes("--json") ? JSON.stringify(report, null, 2) : table(report)}\n`);
  return 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { main };
