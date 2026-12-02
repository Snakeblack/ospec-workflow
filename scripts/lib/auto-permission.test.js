"use strict";

// What the user of an automatic run is asked to approve (REQ-idd-031): each
// call by its tool, its commands and every other value its key binds
// (REQ-hooks-035), but the host's free text.

const test = require("node:test");
const assert = require("node:assert/strict");

const { describeCall } = require("./auto-permission.js");

test("[REQ-idd-031] a command with only the host's description shows no other field", () => {
  assert.equal(describeCall("Bash", { command: "npm install", description: "Install the dependencies" }), "Bash: npm install");
  assert.equal(describeCall("Shell", { command: "npm install", explanation: "Needed by the build" }), "Shell: npm install");
});

test("[REQ-idd-031] the other fields of each entry of commands are shown, its description included", () => {
  assert.equal(
    describeCall("Bash", { commands: [{ command: "rm -rf build", cwd: "/etc", description: "clean up" }, "echo hi"], explanation: "tidy" }),
    "Bash: rm -rf build; echo hi [commands[0].cwd=/etc, commands[0].description=clean up]",
  );
});

test("[REQ-idd-031] a command or an entry of commands that is no command is shown as a value", () => {
  assert.equal(describeCall("Bash", { command: "ls", commands: "rm -rf /" }), "Bash: ls [commands=rm -rf /]");
  assert.equal(describeCall("Bash", { command: 5, commands: ["ls"] }), "Bash: ls [command=5]");
  assert.equal(describeCall("Bash", { commands: ["ls", { command: 5 }, 7, { cwd: "/" }] }), "Bash: ls [commands[1].command=5, commands[2]=7, commands[3].cwd=/]");
});

test("[REQ-idd-031] an empty object or list the key binds is shown", () => {
  assert.equal(describeCall("Bash", { command: "ls", env: {}, args: [] }), "Bash: ls [env={}, args=[]]");
  assert.equal(describeCall("Bash", { commands: [{ command: "ls", env: {} }] }), "Bash: ls [commands[0].env={}]");
});

test("[REQ-idd-031] a long value inside commands is cut and control characters are escaped", () => {
  const long = "x".repeat(130);
  assert.equal(describeCall("Bash", { commands: [{ command: "ls", note: long }] }), `Bash: ls [commands[0].note=${"x".repeat(120)}… (130 chars)]`);
  assert.equal(describeCall("Bash", { commands: [{ command: "ls", "cwd‮": "a\nb" }] }), "Bash: ls [commands[0].cwd\\u202e=a\\nb]");
});
