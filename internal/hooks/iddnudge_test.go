// E1.51: the shared cases of internal/testdata/idd-nudge/, which the Node
// hooks run too (scripts/hooks/lib/idd-nudge.parity.test.js), so both
// implementations compute the same fingerprint, answer the same and write the
// same record.
package hooks_test

import (
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/snakeblack/ospec-workflow/internal/hooks"
)

const iddNudgeCase = "../testdata/idd-nudge"

type nudgeStep struct {
	Hook   string            `json:"hook"`
	Input  map[string]any    `json:"input"`
	Expect any               `json:"expect"`
	Write  map[string]string `json:"write"`
	Turns  *string           `json:"turns"`
}

type nudgeCase struct {
	Commit      []string `json:"commit"`
	Fingerprint struct {
		Write    map[string]string `json:"write"`
		IDs      []string          `json:"ids"`
		Expected string            `json:"expected"`
	} `json:"fingerprint"`
	Steps  []nudgeStep `json:"steps"`
	Record string      `json:"record"`
}

func readNudgeCase(t *testing.T) nudgeCase {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(iddNudgeCase, "case.json"))
	if err != nil {
		t.Fatal(err)
	}
	var c nudgeCase
	if err := json.Unmarshal(raw, &c); err != nil {
		t.Fatal(err)
	}
	return c
}

// nudgeProject copies the workspace into a git repository whose HEAD is the
// same on every machine: a fixed author, committer and date, and no git
// configuration. The hooks run git with the same environment.
func nudgeProject(t *testing.T, c nudgeCase) string {
	t.Helper()
	base := t.TempDir()
	empty := filepath.Join(base, "empty.gitconfig")
	if err := os.WriteFile(empty, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	stamp := "2026-01-01T00:00:00Z"
	for key, value := range map[string]string{
		"GIT_CONFIG_GLOBAL":   empty,
		"GIT_CONFIG_NOSYSTEM": "1",
		"GIT_AUTHOR_NAME":     "ospec",
		"GIT_AUTHOR_EMAIL":    "ospec@example.invalid",
		"GIT_AUTHOR_DATE":     stamp,
		"GIT_COMMITTER_NAME":  "ospec",
		"GIT_COMMITTER_EMAIL": "ospec@example.invalid",
		"GIT_COMMITTER_DATE":  stamp,
		"DISABLE_IDD_NUDGE":   "",
		"OSPEC_TARGET":        "",
	} {
		t.Setenv(key, value)
	}
	root := filepath.Join(base, "repo")
	copyTree(t, filepath.Join(iddNudgeCase, "workspace"), root)
	git := func(args ...string) {
		t.Helper()
		if out, err := exec.Command("git", append([]string{"-C", root}, args...)...).CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v\n%s", args, err, out)
		}
	}
	git("init", "-q", "-b", "main")
	git(append([]string{"add", "--"}, c.Commit...)...)
	git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "init")
	return root
}

func writeNudgeFiles(t *testing.T, root string, files map[string]string) {
	t.Helper()
	for file, content := range files {
		path := filepath.Join(root, filepath.FromSlash(file))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

func TestIddNudgeSharedFingerprint(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	writeNudgeFiles(t, root, c.Fingerprint.Write)
	got, err := hooks.NudgeFingerprint(root, c.Fingerprint.IDs)
	if err != nil {
		t.Fatal(err)
	}
	if got != c.Fingerprint.Expected {
		t.Fatalf("fingerprint %s, want %s", got, c.Fingerprint.Expected)
	}
}

func TestIddNudgeSharedSteps(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	for index, step := range c.Steps {
		if step.Write != nil {
			writeNudgeFiles(t, root, step.Write)
			continue
		}
		input := map[string]any{"cwd": root}
		for key, value := range step.Input {
			input[key] = value
		}
		stdin, _ := json.Marshal(input)
		out, code := hooks.Dispatch([]string{step.Hook}, stdin)
		if code != 0 {
			t.Fatalf("step %d: %s exited %d: %s", index, step.Hook, code, out)
		}
		var got any
		if err := json.Unmarshal(out, &got); err != nil {
			t.Fatalf("step %d: %s output: %v; raw=%q", index, step.Hook, err, out)
		}
		if !reflect.DeepEqual(got, step.Expect) {
			t.Fatalf("step %d: %s %v answered %s, want %v", index, step.Hook, step.Input, out, step.Expect)
		}
		if step.Turns != nil {
			if turns, err := os.ReadFile(filepath.Join(root, ".ospec", "turns")); err != nil || string(turns) != *step.Turns+"\n" {
				t.Fatalf("step %d: turns %q (%v), want %q", index, turns, err, *step.Turns+"\n")
			}
		}
	}
	record, err := os.ReadFile(filepath.Join(root, ".ospec", "idd-nudge.json"))
	if err != nil {
		t.Fatal(err)
	}
	if string(record) != c.Record {
		t.Fatalf("record:\n%s\nwant:\n%s", record, c.Record)
	}
}

func dispatchNudge(t *testing.T, hook string, input map[string]any) map[string]any {
	t.Helper()
	stdin, _ := json.Marshal(input)
	out, code := hooks.Dispatch([]string{hook}, stdin)
	if code != 0 {
		t.Fatalf("%s exited %d: %s", hook, code, out)
	}
	var got map[string]any
	if err := json.Unmarshal(out, &got); err != nil {
		t.Fatalf("%s output: %v; raw=%q", hook, err, out)
	}
	return got
}

func TestIddNudgePauseIsLocalToChangeAndTree(t *testing.T) {
	c := readNudgeCase(t)
	root, other := nudgeProject(t, c), nudgeProject(t, c)
	raw, err := os.ReadFile(filepath.Join(root, "idd", "fix-a", "state.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	var state map[string]any
	if err := json.Unmarshal(raw, &state); err != nil {
		t.Fatal(err)
	}
	state["pause_reason"] = "private reason"
	state["gates"] = []any{map[string]any{"id": "user-decision", "status": "open", "reason": "When?"}}
	paused, _ := json.Marshal(state)
	writeNudgeFiles(t, root, map[string]string{"idd/fix-a/state.yaml": string(paused)})
	for _, tree := range []string{root, other} {
		input := map[string]any{"cwd": tree, "session_id": "s1"}
		dispatchNudge(t, "session-start", input)
		writeNudgeFiles(t, tree, map[string]string{"app.js": "edited"})
		reason, _ := dispatchNudge(t, "stop", input)["reason"].(string)
		if !strings.Contains(reason, "s-close") || strings.Contains(reason, "fix-a") != (tree == other) {
			t.Fatalf("unexpected continuation in %s: %s", tree, reason)
		}
	}
}

func TestIddNudgeOpenGateAsksNothing(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	copyTree(t, filepath.Join(iddSessionCases, "steps", "workspace", "idd", "s-gate"), filepath.Join(root, "idd", "s-gate"))
	dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"})
	writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
	if got := dispatchNudge(t, "stop", map[string]any{"cwd": root, "session_id": "s1"}); got["continue"] != true || got["decision"] != nil {
		t.Fatalf("an open gate is a legitimate stop, got %v", got)
	}
}

// E1.112: a question of the agent that no other gate asks, recorded as an
// open user-decision gate, waits for the user like any open gate.
func TestIddNudgeUserDecisionAsksNothing(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	dir := filepath.Join(root, "idd", "s-gate")
	copyTree(t, filepath.Join(iddSessionCases, "steps", "workspace", "idd", "s-gate"), dir)
	raw, err := os.ReadFile(filepath.Join(dir, "state.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	var state map[string]any
	if err := json.Unmarshal(raw, &state); err != nil {
		t.Fatal(err)
	}
	state["gates"] = []any{map[string]any{"id": "user-decision", "status": "open", "reason": "Widen Copilot's permissions with --add-dir?"}}
	out, _ := json.MarshalIndent(state, "", "  ")
	if err := os.WriteFile(filepath.Join(dir, "state.yaml"), append(out, '\n'), 0o644); err != nil {
		t.Fatal(err)
	}
	started := dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"})
	context, _ := started["hookSpecificOutput"].(map[string]any)["additionalContext"].(string)
	if !strings.Contains(context, "- `s-gate`: Resolve the `user-decision` gate with the user") {
		t.Fatalf("the change stays open with its question as the next step, got %q", context)
	}
	writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
	if got := dispatchNudge(t, "stop", map[string]any{"cwd": root, "session_id": "s1"}); got["continue"] != true || got["decision"] != nil {
		t.Fatalf("an open user-decision gate is a legitimate stop, got %v", got)
	}
}

// E1.112: only a non-empty list of background work or wake-ups is a wait;
// any other value leaves the Stop to ask.
func TestIddNudgeWaitNeedsANonEmptyList(t *testing.T) {
	for _, wait := range []map[string]any{
		{"background_tasks": nil},
		{"background_tasks": map[string]any{"id": "b1"}},
		{"session_crons": []any{}},
	} {
		c := readNudgeCase(t)
		root := nudgeProject(t, c)
		dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"})
		writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
		input := map[string]any{"cwd": root, "session_id": "s1"}
		for key, value := range wait {
			input[key] = value
		}
		if got := dispatchNudge(t, "stop", input); got["decision"] != "block" {
			t.Fatalf("%v is no wait, so the Stop asks; got %v", wait, got)
		}
	}
}

// A count that fails after its rename has landed, so a Stop whose count
// failed lets the turn end: it never asks to continue with the count one turn
// ahead.
func TestIddNudgeLetsTheTurnEndWhenTheCountFailed(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	defer hooks.SetCountTurnForTest(func(workspace string) error {
		if err := hooks.CountTurnEndForTest(workspace); err != nil {
			return err
		}
		return errors.New("sync refused")
	})()
	dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"})
	writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
	got := dispatchNudge(t, "stop", map[string]any{"cwd": root, "session_id": "s1"})
	if got["continue"] != true || got["decision"] != nil || got["systemMessage"] != "Stop hook could not count the turn end: sync refused" {
		t.Fatalf("a count that failed lets the turn end, got %v", got)
	}
	if turns, err := os.ReadFile(filepath.Join(root, ".ospec", "turns")); err != nil || string(turns) != "1\n" {
		t.Fatalf("turns %q (%v), want the landed turn end kept", turns, err)
	}
}

// A Stop that cannot take back the turn end it counted lets the turn end: it
// never asks to continue with the count one turn ahead.
func TestIddNudgeKeepsTheTurnWhenItCannotTakeItBack(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	defer hooks.SetUncountTurnForTest(func(string) error { return errors.New("rename refused") })()
	dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"})
	writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
	got := dispatchNudge(t, "stop", map[string]any{"cwd": root, "session_id": "s1"})
	if got["continue"] != true || got["decision"] != nil || got["systemMessage"] != "Stop hook could not take back the turn end: rename refused" {
		t.Fatalf("a turn end it cannot take back lets the turn end, got %v", got)
	}
	if turns, err := os.ReadFile(filepath.Join(root, ".ospec", "turns")); err != nil || string(turns) != "1\n" {
		t.Fatalf("turns %q (%v), want the turn end counted", turns, err)
	}
}

func TestIddNudgeDisabled(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	t.Setenv("DISABLE_IDD_NUDGE", "true")
	if got := dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"}); got["hookSpecificOutput"] != nil {
		t.Fatalf("no context when disabled, got %v", got)
	}
	writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
	if got := dispatchNudge(t, "stop", map[string]any{"cwd": root, "session_id": "s1"}); got["continue"] != true {
		t.Fatalf("no request when disabled, got %v", got)
	}
	if _, err := os.Stat(filepath.Join(root, ".ospec", "idd-nudge.json")); !os.IsNotExist(err) {
		t.Fatalf("no record when disabled: %v", err)
	}
}

func TestIddNudgeCursorFirstPromptOnly(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	t.Setenv("OSPEC_TARGET", "cursor")
	prompt := map[string]any{"cwd": root, "conversation_id": "c1"}
	if got := dispatchNudge(t, "session-start", prompt); got["hookSpecificOutput"] == nil {
		t.Fatalf("the first prompt gets the open changes, got %v", got)
	}
	if got := dispatchNudge(t, "session-start", prompt); got["hookSpecificOutput"] != nil {
		t.Fatalf("a later prompt does not, got %v", got)
	}
}

func TestIddNudgeCorruptRecordStartsAgain(t *testing.T) {
	c := readNudgeCase(t)
	root := nudgeProject(t, c)
	writeNudgeFiles(t, root, map[string]string{".ospec/idd-nudge.json": "{not json"})
	dispatchNudge(t, "session-start", map[string]any{"cwd": root, "session_id": "s1"})
	writeNudgeFiles(t, root, map[string]string{"app.js": "module.exports = 2;\n"})
	if got := dispatchNudge(t, "stop", map[string]any{"cwd": root, "session_id": "s1"}); got["decision"] != "block" {
		t.Fatalf("a corrupt record starts again, got %v", got)
	}
}

func TestIddNudgeUnreadableTreeSaysWhy(t *testing.T) {
	t.Setenv("DISABLE_IDD_NUDGE", "")
	ws := t.TempDir()
	copyTree(t, filepath.Join(iddNudgeCase, "workspace"), ws)
	got := dispatchNudge(t, "stop", map[string]any{"cwd": ws, "session_id": "s1"})
	message, _ := got["systemMessage"].(string)
	const prefix = "ospec did not ask to continue the open IDD changes: it could not read the work tree ("
	if got["continue"] != true || len(message) <= len(prefix) || message[:len(prefix)] != prefix {
		t.Fatalf("outside git the Stop continues and says why, got %v", got)
	}
}
