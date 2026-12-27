package hooks_test

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func hookFile(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

// Each install holds just one producer. Falling back from a broken binary
// must never let Node pass the same test twice.
func parityInstall(t *testing.T, port string) (dir, binary string) {
	t.Helper()
	root := t.TempDir()
	dir = filepath.Join(root, "scripts", "hooks")
	source := filepath.Join("..", "..")
	files := []string{"ospec-hooks-launch.js", "ospec-codex-hook.js"}
	if port == "node" {
		for _, lib := range []string{"scripts/lib", "scripts/hooks/lib", "schemas/foundation"} {
			if err := os.CopyFS(filepath.Join(root, lib), os.DirFS(filepath.Join(source, lib))); err != nil {
				t.Fatal(err)
			}
		}
		files = append(files, "pre-compact.js", "pre-tool-use.js", "commit-msg-hook.js")
	}
	for _, file := range files {
		writeSessionFile(t, filepath.Join(dir, file), hookFile(t, filepath.Join(source, "scripts", "hooks", file)))
	}
	if port == "go" {
		binary = filepath.Join(dir, "ospec-hooks")
		if runtime.GOOS == "windows" {
			binary += ".exe"
		}
		build := exec.Command("go", "build", "-o", binary, "../../cmd/ospec-hooks")
		if out, err := build.CombinedOutput(); err != nil {
			t.Fatalf("%v: %s", err, out)
		}
	}
	return dir, binary
}

func parityProcess(t *testing.T, ws, input string, args ...string) string {
	t.Helper()
	cmd := exec.Command(args[0], args[1:]...)
	cmd.Dir = ws
	cmd.Stdin = strings.NewReader(input)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %s", err, out)
	}
	return strings.TrimSpace(string(out))
}

func TestPreCompactAdvisoryParity(t *testing.T) {
	t.Setenv("OSPEC_AUTO_SESSION", "")
	t.Setenv("OSPEC_TARGET", "claude")
	t.Setenv("OSPEC_CODEX_WRAPPER", "")
	t.Setenv("OSPEC_CODEX_IDD_ONLY", "")
	t.Setenv("OSPEC_SUMMARY_INSTRUCTIONS", "")
	t.Run("codex/direct", func(t *testing.T) {
		const script = `
const assert = require("node:assert/strict");
const { normalizeCodexHookOutput } = require("../../scripts/hooks/ospec-hooks-launch.js");
const adapt = output => normalizeCodexHookOutput("pre-tool-use", output);
const bypass = JSON.parse(require("../testdata/parity/pre-tool-use-bypass.json").expectedStdout);
const context = additionalContext => ({hookSpecificOutput: {hookEventName: "PreToolUse", additionalContext}});
assert.deepEqual(adapt(bypass), context(bypass.hookSpecificOutput.permissionDecisionReason));
assert.deepEqual(adapt({systemMessage: bypass.systemMessage}), context(bypass.systemMessage));
assert.deepEqual(adapt({hookSpecificOutput: bypass.hookSpecificOutput}), {});`
		parityProcess(t, ".", "", "node", "-e", script)
	})
	for _, port := range []string{"go", "node"} {
		dir, binary := parityInstall(t, port)
		t.Run(port+"/direct", func(t *testing.T) {
			invoke := func(ws, input, event string) string {
				if binary != "" {
					return parityProcess(t, ws, input, binary, event)
				}
				return parityProcess(t, ws, input, "node", filepath.Join(dir, event+".js"))
			}
			checkCompactParity(t, invoke, false)
			checkCommandParity(t, invoke, "")
		})
		t.Run(port+"/launcher", func(t *testing.T) {
			invoke := func(ws, input, event string) string {
				flag := map[string]string{"pre-compact": "--summary-instructions", "pre-tool-use": "--output-redaction"}
				return parityProcess(t, ws, input, "node", filepath.Join(dir, "ospec-hooks-launch.js"), event, flag[event])
			}
			checkCompactParity(t, invoke, true)
			checkCommandParity(t, invoke, filepath.Join(dir, "ospec-codex-hook.js"))
		})
	}
}

func checkCompactParity(t *testing.T, invoke func(string, string, string) string, claude bool) {
	t.Helper()
	const prefix = "openspec/changes/demo/"
	for _, tc := range []struct{ route, state, phase, artifact string }{
		{"lite", "phases:\n  proposal:\n    status: done\n  tasks:\n    status: completed", "apply", prefix + "tasks.md"},
		{"standard", "current_phase: verify\nphases:\n  sdd-proposal:\n    status: SUCCESS\n  specs:\n    status: 'verified'\n  design:\n    status: pending\n  notes: |\n    status: done", "design", prefix + "proposal.md"},
		{"lite", "change:\n  current_phase: verify\nruntime:\n  last_completed_artifact: chosen.md", "verify", "chosen.md"},
		{"lite", "phase: archive\nphases:\n  proposal:\n    status: done\n  tasks:\n    status: done\n  apply:\n    status: done\n  verify:\n    status: done\n  archive:\n    status: done", "archive", prefix + "apply-progress.md"},
		{"custom", "phase: tasks\nphases:\n  proposal:\n    status: pending", "tasks", prefix + "specs/x/spec.md"},
	} {
		ws := createPreCompactWorkspace(t)
		state := "status: active\nroute:\n  actual_route: " + tc.route + "\n" + tc.state +
			"\nblocking_questions:\n  - id: B\n    question: Q\n  - detail: D & E\nblockers:\n  - ignored\n"
		change := createPreCompactChange(t, ws, "demo", state, map[string]string{
			"proposal.md": "", "specs/x/spec.md": "", "tasks.md": "", "apply-progress.md": "",
		})
		input, _ := json.Marshal(map[string]string{"cwd": ws})
		out := invoke(ws, string(input), "pre-compact")
		if claude && !strings.HasPrefix(out, "These instructions come from the ospec PreCompact hook.") {
			t.Fatalf("Claude Code PreCompact: %s", out)
		}
		summary := hookFile(t, filepath.Join(ws, ".ospec", "session", "demo", "session-summary.md"))
		want := "## Current phase\n`" + tc.phase + "`\n\n## Last completed artifact\n`" + tc.artifact +
			"`\n\n## Blocking decisions\n- Q\n- {\"detail\":\"D & E\"}\n\n## Approvals"
		if !strings.Contains(summary, want) || hookFile(t, filepath.Join(change, "state.yaml")) != state {
			t.Errorf("%s: expected %s and unchanged state, got %s", tc.route, want, summary)
		}
	}
}

// The commands are fixture data sent on stdin only.
func checkCommandParity(t *testing.T, invoke func(string, string, string) string, codex string) {
	t.Helper()
	ws := t.TempDir()
	check := func(input, want string) {
		t.Helper()
		if got := invoke(ws, input, "pre-tool-use"); got != want {
			t.Errorf("%s: got %q, want %q", input, got, want)
		}
	}
	check(`{"tool_name":"Bash","tool_input":{"command":null}}`, "")
	for _, kind := range []string{"ask", "deny", "neutral", "bypass"} {
		var fixture struct{ Stdin, ExpectedStdout string }
		path := filepath.Join("..", "testdata", "parity", "pre-tool-use-"+kind+".json")
		if err := json.Unmarshal([]byte(hookFile(t, path)), &fixture); err != nil {
			t.Fatal(err)
		}
		check(fixture.Stdin, fixture.ExpectedStdout)
		if kind == "ask" || kind == "deny" {
			var call struct {
				ToolInput json.RawMessage `json:"tool_input"`
			}
			if err := json.Unmarshal([]byte(fixture.Stdin), &call); err != nil {
				t.Fatal(err)
			}
			check(`{"tool_name":"Bash","tool_input":{"command":[`+string(call.ToolInput)+`]}}`, "")
			check(`{"tool_name":"Bash","tool_input":{"command":{},"commands":[`+string(call.ToolInput)+`]}}`, fixture.ExpectedStdout)
			field := strings.Trim(string(call.ToolInput), "{}")
			for _, fields := range []string{field + `,"Command":[]`, `"Command":{},` + field,
				`"commands":[{` + field + `,"Command":[]}],"Commands":[]`} {
				input := `{"tool_name":"Bash","tool_input":{` + fields + `}}`
				check(input, fixture.ExpectedStdout)
				if kind == "deny" && codex != "" {
					t.Run("auto", func(t *testing.T) {
						t.Setenv("OSPEC_AUTO_SESSION", t.TempDir())
						check(input, fixture.ExpectedStdout)
						if got := parityProcess(t, ws, input, "node", codex, "pre-tool-use"); got != fixture.ExpectedStdout {
							t.Errorf("Codex auto: %s", got)
						}
					})
				}
			}
		}
		if codex == "" {
			continue
		}
		want := fixture.ExpectedStdout
		if kind == "neutral" {
			want = "{}"
		} else if kind != "deny" {
			want = `{"hookSpecificOutput":{"hookEventName":"PreToolUse","additionalContext":"Dependency installation requires user approval."}}`
		}
		if got := parityProcess(t, ws, fixture.Stdin, "node", codex, "pre-tool-use"); got != want {
			t.Errorf("Codex %s: got %s, want %s", kind, got, want)
		}
	}
}
