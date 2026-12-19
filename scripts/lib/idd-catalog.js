"use strict";

// The IDD catalog the Go hooks embed (E1.42): internal/iddsession reads the
// signals, obligations, gates, work order and `how` of the CLI from
// CATALOG_FILE instead of keeping lists of its own, as internal/rules embeds
// rules.json. idd-catalog.test.js fails while the file differs from
// renderCatalog(); `node scripts/lib/idd-catalog.js --write` regenerates it.

const fs = require("node:fs");
const path = require("node:path");

const { ANSWER_RETRACTABLE_SIGNALS, EFFORT_LEVELS, EXECUTION_PROFILE, GATES, GATE_STATUSES, INTENT_KINDS, OBLIGATIONS, OBLIGATION_STATUSES, PROFILE_TIERS, RISK_LEVELS, RISK_TABLE, SIGNALS, SIGNAL_SOURCES } = require("./idd-contract.js");
const { CHECKS_REQUIRED, HOW, WORK_ORDER } = require("./idd-next.js");

const CATALOG_FILE = "internal/iddsession/catalog.json";
// Stands for the change id in each `how`; no kebab-case id holds a brace.
const CHANGE_PLACEHOLDER = "{change}";

function iddCatalog() {
  return {
    change_placeholder: CHANGE_PLACEHOLDER,
    signals: SIGNALS.map(({ id, obligation }) => ({ id, obligation })),
    obligations: OBLIGATIONS.map(({ id, evidence }) => {
      if (!HOW[id]) throw new Error(`obligation ${id} has no how in idd-next.js`);
      return { id, evidence, how: HOW[id](CHANGE_PLACEHOLDER) };
    }),
    work_order: [...WORK_ORDER],
    gates: [...GATES],
    checks_required: [...CHECKS_REQUIRED],
    signal_sources: [...SIGNAL_SOURCES],
    intent_kinds: [...INTENT_KINDS],
    obligation_statuses: [...OBLIGATION_STATUSES],
    gate_statuses: [...GATE_STATUSES],
    // The risk levels, from the lowest, and the level of each kind and signal
    // (E1.79): a feature of the highest owes a question (E1.75), which decides
    // the ask-open-facts step of the session hooks (E1.51).
    risk_levels: [...RISK_LEVELS],
    risk_table: { kinds: { ...RISK_TABLE.kinds }, signals: { ...RISK_TABLE.signals } },
    // The execution profile of an agent ospec hands work to (E1.94): the
    // tiers and the effort levels from the lowest, the highest effort an
    // agent is launched with, the size above which a change is large and the
    // tier each level raises the floor to.
    execution_profile: {
      tiers: [...PROFILE_TIERS],
      effort_levels: [...EFFORT_LEVELS],
      effort_cap: EXECUTION_PROFILE.effort_cap,
      large: { ...EXECUTION_PROFILE.large },
      levels: Object.fromEntries(Object.entries(EXECUTION_PROFILE.levels).map(([level, raise]) => [level, { ...raise }])),
    },
    // The signals the user's answer may retract (#416, E1.58, E1.50): the
    // step line of the obligation one derives names that way out.
    answer_retractable_signals: [...ANSWER_RETRACTABLE_SIGNALS],
  };
}

function renderCatalog() {
  return `${JSON.stringify(iddCatalog(), null, 2)}\n`;
}

if (require.main === module) {
  if (process.argv[2] === "--write") {
    fs.writeFileSync(path.join(__dirname, "..", "..", CATALOG_FILE), renderCatalog());
  } else {
    process.stdout.write(renderCatalog());
  }
}

module.exports = { CATALOG_FILE, CHANGE_PLACEHOLDER, iddCatalog, renderCatalog };
