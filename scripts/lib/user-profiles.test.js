"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  INFERRED_PROFILE,
  PROFILE_EFFORTS,
  PROFILE_ROLES,
  activeRoleOverride,
  deleteUserProfile,
  formatUserProfiles,
  isProfileEffort,
  isProfileName,
  parseProfileFlag,
  parseUserProfiles,
  prepareUserProfile,
  readUserProfiles,
  roleForAgent,
  saveUserProfile,
  setActiveProfile,
  userProfilesPath,
} = require("./user-profiles.js");
const { readUserModels, writeUserModels } = require("./user-models.js");

function tempHome(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ospec-user-profiles-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { homedir: () => dir, env: {}, platform: process.platform };
}

test("profiles live in ~/.config/ospec/profiles.yaml (or APPDATA on Windows), separate from models.yaml", () => {
  assert.equal(userProfilesPath({ env: {}, platform: "linux", homedir: () => "/home/u" }), "/home/u/.config/ospec/profiles.yaml");
  assert.equal(userProfilesPath({ env: { XDG_CONFIG_HOME: "/xdg" }, platform: "linux", homedir: () => "/home/u" }), "/xdg/ospec/profiles.yaml");
  assert.equal(userProfilesPath({ env: { APPDATA: "C:\\Users\\u\\AppData\\Roaming" }, platform: "win32", homedir: () => "C:\\Users\\u" }), "C:\\Users\\u\\AppData\\Roaming\\ospec\\profiles.yaml");
});

test("profile names are lowercase kebab-case 1..32 chars, and inferido is reserved", () => {
  for (const ok of ["a", "rapido", "deep-review", "v2-fast-01", "a".repeat(32)]) {
    assert.equal(isProfileName(ok), true, ok);
  }
  for (const bad of ["", "inferido", "Rapido", "with space", "-lead", "trail-", "double--dash", "a_b", "a".repeat(33)]) {
    assert.equal(isProfileName(bad), false, bad);
  }
  assert.deepEqual(PROFILE_ROLES, ["explorer", "worker", "reviewers"]);
  assert.deepEqual(PROFILE_EFFORTS, ["low", "medium", "high", "xhigh"]);
  assert.equal(isProfileEffort("max"), false, "max is never allowed");
});

test("roleForAgent maps explorer, worker and all six reviewers, and nothing else", () => {
  assert.equal(roleForAgent("idd-explorer"), "explorer");
  assert.equal(roleForAgent("idd-worker"), "worker");
  for (const reviewer of ["review-trust", "review-correction", "review-change", "review-runtime", "review-evolution", "review-efficiency"]) {
    assert.equal(roleForAgent(reviewer), "reviewers", reviewer);
  }
  assert.equal(roleForAgent("sdd-apply"), null);
  assert.equal(roleForAgent("handbook"), null);
});

test("parse and format round-trip saved profiles and normalize inferido to omitted", () => {
  const input = {
    active: "equilibrado",
    profiles: {
      equilibrado: {
        explorer: { model: "haiku", effort: "low" },
        worker: { model: "gpt-6 Sol (copilot)", effort: "medium" },
        reviewers: { effort: "xhigh" },
      },
      vacio: {},
    },
  };
  const formatted = formatUserProfiles(input);
  assert.deepEqual(parseUserProfiles(formatted), input);

  // Explicit "inferido" values normalize to omitted.
  const withInferred = parseUserProfiles([
    "active: rapido",
    "profiles:",
    "  rapido:",
    "    explorer:",
    "      model: inferido",
    "      effort: inferido",
    "    worker:",
    "      model: sonnet",
    "      effort: low",
  ].join("\n"));
  assert.deepEqual(withInferred, { active: "rapido", profiles: { rapido: { worker: { model: "sonnet", effort: "low" } } } });
});

test("parser rejects max effort, reserved inferido profile, unknown active and malformed syntax", () => {
  for (const [label, text] of [
    ["effort max", "active: rapido\nprofiles:\n  rapido:\n    worker:\n      effort: max\n"],
    ["reserved profile", "active: inferido\nprofiles:\n  inferido:\n    worker:\n      effort: low\n"],
    ["unknown active", "active: missing\nprofiles:\n  rapido:\n    worker:\n      effort: low\n"],
    ["unknown role", "active: rapido\nprofiles:\n  rapido:\n    planner:\n      effort: low\n"],
    ["duplicate profile", "active: rapido\nprofiles:\n  rapido:\n  rapido:\n"],
    ["invalid profile name", "active: Bad\nprofiles:\n  Bad:\n"],
  ]) {
    assert.throws(() => parseUserProfiles(text), label);
  }
});

test("save, activate, delete and corrupt-file protection never touch models.yaml", (t) => {
  const options = tempHome(t);
  // Existing models.yaml must remain untouched across all profile writes.
  writeUserModels("codex", { premium: "gpt-sol" }, options);
  const modelsBefore = fs.readFileSync(path.join(path.dirname(userProfilesPath(options)), "models.yaml"), "utf8");

  assert.equal(readUserProfiles(options).active, INFERRED_PROFILE);
  // Activating inferido without a file creates none.
  setActiveProfile(INFERRED_PROFILE, options);
  assert.equal(fs.existsSync(userProfilesPath(options)), false);

  saveUserProfile("rapido", { explorer: { model: "haiku", effort: "low" }, worker: { model: "sonnet", effort: "medium" }, reviewers: { effort: "high" } }, { ...options, activate: true });
  const loaded = readUserProfiles(options);
  assert.equal(loaded.active, "rapido");
  assert.deepEqual(activeRoleOverride("idd-worker", loaded), { name: "rapido", role: "worker", model: "sonnet", effort: "medium" });
  assert.deepEqual(activeRoleOverride("review-trust", loaded), { name: "rapido", role: "reviewers", effort: "high" });
  assert.equal(activeRoleOverride("sdd-apply", loaded), null);

  // Reserved profile cannot be saved or deleted, and max effort is refused.
  assert.throws(() => saveUserProfile("inferido", {}, options), /reservado/);
  assert.throws(() => deleteUserProfile("inferido", options), /reservado/);
  assert.throws(() => saveUserProfile("malo", { worker: { effort: "max" } }, options), /nunca max/);

  // Deleting the active profile resets active to inferido.
  deleteUserProfile("rapido", options);
  const afterDelete = readUserProfiles(options);
  assert.equal(afterDelete.active, INFERRED_PROFILE);
  assert.deepEqual(afterDelete.profiles, {});
  assert.equal(activeRoleOverride("idd-worker", afterDelete), null);

  // models.yaml is byte-for-byte untouched and still readable.
  assert.equal(fs.readFileSync(path.join(path.dirname(userProfilesPath(options)), "models.yaml"), "utf8"), modelsBefore);
  assert.deepEqual(readUserModels(options).models, { codex: { premium: "gpt-sol" } });

  // Corrupt file falls back to inferido with both Spanish and English warnings, and refuses overwrite.
  fs.writeFileSync(userProfilesPath(options), "active: ghost\n", "utf8");
  const broken = readUserProfiles(options);
  assert.equal(broken.active, INFERRED_PROFILE);
  assert.match(broken.warning, /se ignora/);
  assert.match(broken.doctorWarning, /ignoring/);
  assert.throws(() => saveUserProfile("nuevo", {}, options), /corrige o borra/);
  assert.throws(() => setActiveProfile(INFERRED_PROFILE, options), /corrige o borra/);
});

test("parseProfileFlag and prepareUserProfile handle --profile, dry-run, unlisted models and unsupported effort", (t) => {
  assert.deepEqual(parseProfileFlag(["--with-sdd", "--profile", "rapido"]), { argv: ["--with-sdd"], profile: "rapido", error: null });
  assert.deepEqual(parseProfileFlag(["--profile=inferido", "--dry-run"]), { argv: ["--dry-run"], profile: "inferido", error: null });
  assert.match(parseProfileFlag(["--profile"]).error, /necesita un nombre/);

  const options = tempHome(t);
  saveUserProfile("rapido", { worker: { model: "zai/glm-gone", effort: "high" }, explorer: { model: "zai/glm-5", effort: "low" } }, options);

  // Unknown profile fails naming available ones.
  const unknown = prepareUserProfile(["--profile", "nada"], "claude", options);
  assert.match(unknown.error, /perfil desconocido "nada": disponibles: inferido, rapido/);

  // Dry run activates for this run only without persisting.
  const dry = prepareUserProfile(["--profile", "rapido"], "cursor", { ...options, persist: false });
  assert.equal(dry.error, null);
  assert.equal(dry.name, "rapido");
  assert.equal(readUserProfiles(options).active, INFERRED_PROFILE);
  assert.deepEqual(dry.unsupportedEffort, ["explorer", "worker"], "Cursor has no agent effort field");
  assert.deepEqual(dry.agentProfile, { explorer: { model: "zai/glm-5" }, worker: { model: "zai/glm-gone" } });

  // Persist activates on disk and OpenCode filters unlisted models whose provider is listed.
  const oc = prepareUserProfile(["--profile", "rapido"], "opencode", { ...options, persist: true, listing: { models: ["zai/glm-5"] } });
  assert.equal(oc.error, null);
  assert.equal(readUserProfiles(options).active, "rapido");
  assert.deepEqual(oc.unlisted, [{ role: "worker", model: "zai/glm-gone", profile: "rapido" }]);
  assert.deepEqual(oc.unsupportedEffort, [], "OpenCode writes variant");
  assert.deepEqual(oc.agentProfile, { explorer: { model: "zai/glm-5", effort: "low" }, worker: { effort: "high" } });

  // GitHub Copilot supports reasoning-effort in agent frontmatter (E1.172).
  const copilot = prepareUserProfile([], "github-copilot", { ...options, persist: false });
  assert.equal(copilot.error, null);
  assert.deepEqual(copilot.unsupportedEffort, [], "GitHub Copilot writes reasoning-effort");
  assert.deepEqual(copilot.agentProfile, { explorer: { model: "zai/glm-5", effort: "low" }, worker: { model: "zai/glm-gone", effort: "high" } });
});
