"use strict";

function scanTomlLine(line, initialState) {
  const content = line.replace(/(?:\r\n|\n)$/, "");
  let state = initialState;
  let index = 0;
  while (index < content.length) {
    if (state === "multiline-basic") {
      if (content.startsWith('"""', index)) {
        state = "normal";
        index += 3;
      } else if (content[index] === "\\") {
        index += 2;
      } else {
        index += 1;
      }
      continue;
    }
    if (state === "multiline-literal") {
      if (content.startsWith("'''", index)) {
        state = "normal";
        index += 3;
      } else {
        index += 1;
      }
      continue;
    }

    const character = content[index];
    if (character === "#") break;
    if (content.startsWith('"""', index)) {
      state = "multiline-basic";
      index += 3;
      continue;
    }
    if (content.startsWith("'''", index)) {
      state = "multiline-literal";
      index += 3;
      continue;
    }
    if (character === '"') {
      index += 1;
      let closed = false;
      while (index < content.length) {
        if (content[index] === "\\") index += 2;
        else if (content[index] === '"') { index += 1; closed = true; break; }
        else index += 1;
      }
      if (!closed) return { state, valid: false };
      continue;
    }
    if (character === "'") {
      const closing = content.indexOf("'", index + 1);
      if (closing < 0) return { state, valid: false };
      index = closing + 1;
      continue;
    }
    index += 1;
  }
  return { state, valid: true };
}

// Match the explicit table emitted by Codex. Ignore examples in multiline
// strings and reject ambiguous assignments instead of rewriting user text.
function enabledPluginLine(text, id) {
  const lines = text.replace(/^\uFEFF/, "").split("\n");
  let state = "normal";
  let selected = false;
  let found = -1;
  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/\r$/, "");
    if (state === "normal") {
      if (/^\s*\[/.test(line)) {
        const header = /^\s*\[\s*plugins\s*\.\s*(["'])([^"']+)\1\s*\]\s*(?:#.*)?$/.exec(line);
        selected = header?.[2] === id;
      } else if (selected && /^\s*enabled\s*=\s*true\s*(?:#.*)?$/.test(line)) {
        if (found !== -1) return -1;
        found = index;
      }
    }
    const scanned = scanTomlLine(line, state);
    if (!scanned.valid) return -1;
    state = scanned.state;
  }
  return state === "normal" ? found : -1;
}

module.exports = { scanTomlLine, enabledPluginLine };
