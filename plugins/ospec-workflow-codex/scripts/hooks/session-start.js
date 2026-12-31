#!/usr/bin/env node

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { refreshRegistryCache, resolveSkillsRoot } = require("../lib/skill-registry.js");
const { readBaselineState, detectSpecDrift } = require("../lib/ospec-state.js");
const {
  parseCapabilities,
  capabilityNames,
} = require("../lib/capability-registry.js");
const { ARTIFACT_STORE_RELATIVE_PATHS } = require("../lib/artifact-store.js");
const { resolveWorkspaceCwd } = require("../lib/pathsafe.js");
const { resolveGitState, composeAdvisory } = require("./lib/git-state.js");
const { readIddSession, sessionStore } = require("./lib/idd-session.js");
const { sessionStartNudge } = require("./lib/idd-nudge.js");

const CACHE_RELATIVE_PATH = ARTIFACT_STORE_RELATIVE_PATHS.cache;

function buildBaselineHint(baselineState) {
  if (!baselineState) {
    return null;
  }

  const { status, domains_pending, stale_domains } = baselineState;

  if (status === "pending") {
    return "Baseline not started. Run /sdd-baseline to seed openspec/specs/.";
  }

  if (status === "partial") {
    const count = domains_pending.length;
    return `Baseline partial: ${count} domain(s) pending. Run /sdd-baseline to resume.`;
  }

  if (stale_domains.length > 0) {
    const list = stale_domains.join(", ");
    return `Baseline done but ${stale_domains.length} domain(s) stale: ${list}. Run /sdd-baseline refresh to update.`;
  }

  return null;
}

// Collaboration, history and index share a budget below the launcher's 4 s.
function createWorkspaceGitRunner(workspace, deadline = Date.now() + 3000) {
  return function workspaceGitRunner(args, timeoutMs = 3000) {
    const timeout = Math.min(timeoutMs, deadline - Date.now());
    if (timeout <= 0) throw new Error("Git deadline exceeded");
    // A manifest revision must never become a Git option.
    if (args[0] === "diff" && args[2] !== "--cached" && !/^[0-9a-f]+\.\.HEAD$/i.test(args[2])) throw new Error("Invalid revision");
    return execFileSync("git", args, {
      timeout,
      windowsHide: true,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      cwd: workspace,
    });
  };
}

function resolveWorkspace(input, fallbackCwd) {
  const inputCwd = input && typeof input === "object" ? input.cwd : undefined;
  return resolveWorkspaceCwd(inputCwd, fallbackCwd);
}

async function openSpecContext({ store, pluginRoot, target, homeDir, codexHome, now }) {
  let baselineHint = null;
  let activeCapabilities = [];
  try {
    const configContent = await store.readConfig();
    if (configContent !== null) {
      baselineHint = buildBaselineHint(readBaselineState(configContent));
      const parsedCaps = parseCapabilities(configContent);
      activeCapabilities = capabilityNames(parsedCaps);
    }
  } catch {
    // Baseline state read failure must not break session start
  }

  // reused: matching inputs and entries, no write. generated: created or
  // refreshed. Callers tell a cheap cache hit from real regeneration work.
  const refreshed = await refreshRegistryCache({
    cachePath: store.cachePath(),
    pluginRoot,
    skillsRoot: resolveSkillsRoot({ pluginRoot, target, homeDir, codexHome }),
    now,
    describeWorkspace: () => store.describeWorkspace(),
  });
  const registryResult = { status: refreshed.status, path: store.cacheRelativePath };

  const result = { status: "ok", ospecDetected: true, registry: registryResult };
  if (baselineHint !== null) {
    result.baseline = { hint: baselineHint };
  }

  if (activeCapabilities.length > 0) {
    result.capabilities = activeCapabilities;
  }
  return result;
}

async function runSessionStart({
  input = {},
  fallbackCwd = process.cwd(),
  pluginRoot = path.resolve(__dirname, "../.."),
  target = process.env.OSPEC_TARGET,
  homeDir = os.homedir(),
  codexHome = process.env.CODEX_HOME,
  mode,
  now = () => new Date(),
  gitRunner = undefined,
  env = process.env,
} = {}) {
  // OpenCode installs project skills beside plugins/, one level below scripts' root.
  if (input?.plugin_root === path.join(pluginRoot, ".opencode")) pluginRoot = input.plugin_root;
  const workspace = resolveWorkspace(input, fallbackCwd);
  // E1.51: an IDD project needs no openspec/config.yaml, so the open changes
  // are read before the ospec detection.
  const iddStart = await iddSessionStart({ workspace, input, target, env });
  const store = await sessionStore({ mode, workspace });
  const ospecDetected = await store.isInitialized();

  if (!ospecDetected) {
    return withIddStart(store.iddOnly ? { status: "ok" } : {
      status: "ok",
      ospecDetected: false,
      registry: {
        status: "skipped",
        path: store.cacheRelativePath,
      },
    }, iddStart);
  }

  const result = store.iddOnly ? { status: "ok" } :
    await openSpecContext({ store, pluginRoot, target, homeDir, codexHome, now });

  if (process.env.DISABLE_AGENT_SHIELD !== "true") {
    const alerts = [];
    let gitignoreContent = "";
    try {
      gitignoreContent = fs.readFileSync(path.join(workspace, ".gitignore"), "utf8");
    } catch (e) {
      if (e.code !== "ENOENT") {
        console.error(`Warning: failed to read .gitignore: ${e.message}`);
      }
    }

    const gitignoreLines = gitignoreContent
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line && !line.startsWith("#"));

    checkUnignoredEnvFiles(workspace, gitignoreLines, alerts);
    checkEmbeddedCredentials(workspace, alerts);

    if (alerts.length > 0) {
      result.security = {
        status: "warning",
        alerts
      };

      const fileAlerts = alerts.map(a => `${a.file} (${a.reason})`).join(", ");
      result.systemMessage = `Cuidado: Se detectaron riesgos de seguridad en la inicialización: ${fileAlerts}. Por favor asegúrate de corregirlos.`;
    }
  }

  // Git collaboration advisory — checked after the security block.
  // Omitted entirely when the bypass env var is set or when both conditions
  // are absent (clean feature branch).
  const resolvedGitRunner = gitRunner || createWorkspaceGitRunner(workspace);
  if (process.env.DISABLE_GIT_COLLABORATION_GUARD !== "true") {
    const gitState = resolveGitState(resolvedGitRunner);
    const onDefault =
      gitState.defaultBranch !== null &&
      gitState.currentBranch !== null &&
      gitState.defaultBranch === gitState.currentBranch;
    if (onDefault || gitState.dirty === true) {
      const advisory = composeAdvisory(
        onDefault,
        gitState.dirty,
        gitState.currentBranch
      );
      result.gitCollaboration = {
        status: "warning",
        currentBranch: gitState.currentBranch,
        defaultBranch: gitState.defaultBranch,
        // dirtyTree is OMITTED when the status probe failed (dirty === null)
        // so we never falsely report "clean".
        ...(gitState.dirty !== null && { dirtyTree: gitState.dirty }),
        message: advisory,
      };
      result.systemMessage = result.systemMessage
        ? result.systemMessage + "\n" + advisory
        : advisory;
    }
  }

  addSpecDrift(result, workspace, resolvedGitRunner);
  return withIddStart(result, iddStart);
}

function addSpecDrift(result, workspace, gitRunner) {
  // Spec drift advisory — additive, after the git-collaboration block.
  // Independently gated by DISABLE_SPEC_DRIFT_GUARD (single kill switch for
  // both this SessionStart summary and PreToolUse's Step 5c, same precedent
  // as DISABLE_GIT_COLLABORATION_GUARD covering two hook paths). Wrapped so a
  // manifest/git failure can never break session start.
  if (process.env.DISABLE_SPEC_DRIFT_GUARD !== "true") {
    try {
      const drift = detectSpecDrift({ workspace, gitRunner });

      if (drift) {
        result.specDrift = {
          status: "warning",
          domains: drift.domains.map((d) => ({
            domain: d.domain,
            sinceCommit: d.sinceCommit,
            message: `El dominio '${d.domain}' ha derivado desde ${d.sinceCommit}. Considera ejecutar /sdd-reconcile ${d.domain}.`,
          })),
        };

        const names = drift.domains.map((d) => d.domain).join(", ");
        const line = `Deriva de especificación en: ${names}. Considera ejecutar /sdd-reconcile.`;
        result.systemMessage = result.systemMessage
          ? result.systemMessage + "\n" + line
          : line;
      }
    } catch {
      // Drift detection must never break session start.
    }
  }
}

// E1.51: the open IDD changes for the model (additionalContext, which the
// launcher translates for each host) and one line for the user. A failure
// costs the context, never the session start.
async function iddSessionStart({ workspace, input, target, env }) {
  try {
    const entries = await readIddSession(workspace);
    return await sessionStartNudge({ workspace, input, entries, target, env });
  } catch {
    return null;
  }
}

function withIddStart(result, iddStart) {
  if (!iddStart) return result;
  return {
    ...result,
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: iddStart.additionalContext },
    systemMessage: result.systemMessage ? `${result.systemMessage}\n${iddStart.systemMessage}` : iddStart.systemMessage,
  };
}

function matchGitignorePattern(line, file) {
  if (line === file || line === '/' + file || line === file + '/') {
    return true;
  }
  if (line.includes('*')) {
    const escaped = line.replace(/[-\/\\^$+?.()|[\]{}]/g, '\\$&').replace(/\*/g, '.*');
    try {
      if (new RegExp('^' + escaped + '$').test(file)) return true;
    } catch {
      // An invalid .gitignore glob produces a malformed RegExp.
      // Treat it as no-match so the caller sees the file as un-ignored
      // (the safer direction: the user will be warned rather than silently
      // skipped). No debug log is emitted here because matchGitignorePattern
      // is called in a tight loop per file and the pattern source is always
      // the .gitignore content the user wrote.
    }
    const escapedNoSlash = line.replace(/^\//, '').replace(/[-\/\\^$+?.()|[\]{}]/g, '\\$&').replace(/\*/g, '.*');
    try {
      if (new RegExp('^' + escapedNoSlash + '$').test(file)) return true;
    } catch {
      // Same rationale as above: malformed pattern → no-match fallback.
    }
  }
  return false;
}

function checkUnignoredEnvFiles(workspace, gitignoreLines, alerts) {
  const envFiles = [".env", ".env.local", ".env.development", ".env.production", ".npmrc"];
  for (const f of envFiles) {
    if (fs.existsSync(path.join(workspace, f))) {
      const ignored = gitignoreLines.some(line => matchGitignorePattern(line, f));
      if (!ignored) {
        alerts.push({
          type: "unignored-env-file",
          file: f,
          reason: "El archivo sensible no está ignorado en Git"
        });
      }
    }
  }
}

function checkEmbeddedCredentials(workspace, alerts) {
  const gitConfigPath = path.join(workspace, ".git", "config");
  if (fs.existsSync(gitConfigPath)) {
    try {
      const gitConfigContent = fs.readFileSync(gitConfigPath, "utf8");
      if (/https?:\/\/[^/:\s]+:[^/:\s]+@/.test(gitConfigContent)) {
        alerts.push({
          type: "embedded-credentials",
          file: ".git/config",
          reason: "El archivo contiene credenciales en texto plano"
        });
      }
    } catch (e) {
      if (e.code !== "ENOENT") {
        console.error(`Warning: failed to read .git/config: ${e.message}`);
      }
    }
  }
}

async function readJsonInput(stream = process.stdin) {
  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const input = Buffer.concat(chunks).toString("utf8").trim();
  return input ? JSON.parse(input) : {};
}

async function main() {
  try {
    const result = await runSessionStart({
      input: await readJsonInput(),
    });

    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stdout.write(
      `${JSON.stringify({
        status: "error",
        message: error.message,
      })}\n`,
    );
    process.exitCode = 1;
  }
}

if (require.main === module) {
  void main();
}

module.exports = {
  CACHE_RELATIVE_PATH,
  addSpecDrift,
  createWorkspaceGitRunner,
  runSessionStart,
};
