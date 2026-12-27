// Tests for the subagent-stop handler.
// Cases derived from scripts/hooks/subagent-stop.test.js.
package hooks_test

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/snakeblack/ospec-workflow/internal/hooks"
	"github.com/snakeblack/ospec-workflow/internal/store"
)

// ── helpers ────────────────────────────────────────────────────────────────────

type subagentStopResult struct {
	Continue      bool   `json:"continue"`
	SystemMessage string `json:"systemMessage"`
}

func TestNormalizeDispatchCostContextCodexTokenCount(t *testing.T) {
	input := map[string]any{
		"type": "event_msg",
		"payload": map[string]any{
			"type": "token_count",
			"info": map[string]any{
				"last_token_usage": map[string]any{
					"input_tokens":            float64(120),
					"cached_input_tokens":     float64(48),
					"output_tokens":           float64(30),
					"reasoning_output_tokens": float64(7),
					"total_tokens":            float64(150),
				},
			},
		},
	}

	got := hooks.NormalizeDispatchCostContext(input)
	if got["prompt"] != 120 || got["artifact"] != 0 || got["tool_output"] != 0 || got["output"] != 30 || got["duration_ms"] != 0 {
		t.Fatalf("unexpected Codex token_count mapping: %#v", got)
	}
}

func runSubagentStop(t *testing.T, stdin []byte) (subagentStopResult, int) {
	t.Helper()
	out, code := hooks.Dispatch([]string{"subagent-stop"}, stdin)
	if out == nil {
		t.Fatalf("subagent-stop: nil output (handler not registered?)")
	}
	var r subagentStopResult
	if err := json.Unmarshal(out, &r); err != nil {
		t.Fatalf("subagent-stop: parse output: %v; raw=%q", err, out)
	}
	return r, code
}

func createSubagentWorkspace(t *testing.T) string {
	t.Helper()
	return t.TempDir()
}

func readSubagentEvents(t *testing.T, ws string) []map[string]any {
	t.Helper()
	evPath := filepath.Join(ws, filepath.FromSlash(store.RuntimeEventsRelPath))
	data, err := os.ReadFile(evPath)
	if err != nil {
		t.Fatalf("events file missing: %v", err)
	}
	var events []map[string]any
	for _, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
		if line == "" {
			continue
		}
		var m map[string]any
		if err := json.Unmarshal([]byte(line), &m); err != nil {
			t.Fatalf("parse event line: %v; line=%q", err, line)
		}
		events = append(events, m)
	}
	return events
}

// ── isDegradedResolution ──────────────────────────────────────────────────────

func TestSubagentStop_IsDegraded(t *testing.T) {
	cases := []struct {
		resolution string
		wantDeg    bool
	}{
		{"fallback-registry", true},
		{"fallback-path", true},
		{"none", true},
		{"injected", false},
		{"", false},
	}

	for _, tc := range cases {
		t.Run(tc.resolution, func(t *testing.T) {
			got := hooks.IsDegradedResolution(tc.resolution)
			if got != tc.wantDeg {
				t.Errorf("IsDegradedResolution(%q) = %v, want %v", tc.resolution, got, tc.wantDeg)
			}
		})
	}
}

// ── findStructuredResolution ──────────────────────────────────────────────────

func TestSubagentStop_FindStructuredResolution(t *testing.T) {
	t.Run("direct field", func(t *testing.T) {
		v := map[string]any{"skill_resolution": "fallback-registry"}
		got := hooks.FindStructuredResolution(v)
		if got != "fallback-registry" {
			t.Errorf("got %q, want %q", got, "fallback-registry")
		}
	})

	t.Run("nested object", func(t *testing.T) {
		v := map[string]any{
			"status": "partial",
			"inner":  map[string]any{"skill_resolution": "fallback-path"},
		}
		got := hooks.FindStructuredResolution(v)
		if got != "fallback-path" {
			t.Errorf("got %q, want %q", got, "fallback-path")
		}
	})

	t.Run("nested in array", func(t *testing.T) {
		v := []any{
			map[string]any{"skill_resolution": "none"},
		}
		got := hooks.FindStructuredResolution(v)
		if got != "none" {
			t.Errorf("got %q, want %q", got, "none")
		}
	})

	t.Run("healthy resolution not treated as degraded", func(t *testing.T) {
		v := map[string]any{"skill_resolution": "injected"}
		got := hooks.FindStructuredResolution(v)
		if got != "injected" {
			t.Errorf("got %q, want %q", got, "injected")
		}
	})

	t.Run("missing field returns empty", func(t *testing.T) {
		v := map[string]any{"status": "ok"}
		got := hooks.FindStructuredResolution(v)
		if got != "" {
			t.Errorf("got %q, want empty", got)
		}
	})
}

// ── degraded resolution recorded ─────────────────────────────────────────────

func TestSubagentStop_RecordsDegradedResolution(t *testing.T) {
	ws := createSubagentWorkspace(t)
	stdin, _ := json.Marshal(map[string]any{
		"cwd":        ws,
		"timestamp":  "2026-06-10T10:35:00+02:00",
		"agent_type": "sdd-apply",
		"result": map[string]any{
			"status":           "success",
			"skill_resolution": "fallback-registry",
		},
	})

	r, code := runSubagentStop(t, stdin)

	if code != 0 {
		t.Errorf("exitCode: got %d, want 0", code)
	}
	if !r.Continue {
		t.Errorf("continue: got false, want true")
	}
	if r.SystemMessage == "" {
		t.Error("systemMessage: empty, want non-empty for degraded resolution")
	}

	events := readSubagentEvents(t, ws)
	if len(events) != 1 {
		t.Fatalf("events: got %d, want 1", len(events))
	}
	ev := events[0]
	if ev["timestamp"] != "2026-06-10T10:35:00+02:00" {
		t.Errorf("timestamp: got %v", ev["timestamp"])
	}
	if ev["agent"] != "sdd-apply" {
		t.Errorf("agent: got %v", ev["agent"])
	}
	if ev["skill_resolution"] != "fallback-registry" {
		t.Errorf("skill_resolution: got %v", ev["skill_resolution"])
	}
	if ev["action"] != "refresh-registry-next-delegation" {
		t.Errorf("action: got %v", ev["action"])
	}
}

func TestSubagentStop_HealthyResolutionSkipped(t *testing.T) {
	ws := createSubagentWorkspace(t)
	stdin, _ := json.Marshal(map[string]any{
		"cwd":        ws,
		"agent_type": "sdd-design",
		"result":     `{"skill_resolution":"injected"}`,
	})

	r, _ := runSubagentStop(t, stdin)

	if !r.Continue {
		t.Errorf("continue: got false, want true")
	}
	// No events file should be created.
	evPath := filepath.Join(ws, filepath.FromSlash(store.RuntimeEventsRelPath))
	if _, err := os.Stat(evPath); err == nil {
		t.Error("events file should NOT exist for healthy resolution")
	}
	// No .ospec dir at all.
	if _, err := os.Stat(filepath.Join(ws, ".ospec")); err == nil {
		t.Error(".ospec dir should NOT exist for healthy resolution")
	}
}

func TestSubagentStop_NullResolutionSkipped(t *testing.T) {
	ws := createSubagentWorkspace(t)
	stdin, _ := json.Marshal(map[string]any{
		"cwd":        ws,
		"agent_type": "Plan",
	})

	r, _ := runSubagentStop(t, stdin)

	if !r.Continue {
		t.Errorf("continue: got false, want true")
	}
	if r.SystemMessage != "" {
		t.Errorf("systemMessage: got %q, want empty for unavailable resolution", r.SystemMessage)
	}
}

func TestSubagentStop_AppendsMultipleEvents(t *testing.T) {
	ws := createSubagentWorkspace(t)

	for _, tc := range []struct {
		agent      string
		resolution string
		ts         string
	}{
		{"sdd-apply", "none", "2026-06-10T08:35:00.000Z"},
		{"sdd-spec", "fallback-path", "2026-06-10T08:36:00.000Z"},
	} {
		stdin, _ := json.Marshal(map[string]any{
			"cwd":        ws,
			"agent_type": tc.agent,
			"timestamp":  tc.ts,
			"result":     map[string]any{"skill_resolution": tc.resolution},
		})
		runSubagentStop(t, stdin)
	}

	events := readSubagentEvents(t, ws)
	if len(events) != 2 {
		t.Fatalf("events: got %d, want 2", len(events))
	}
	if events[0]["skill_resolution"] != "none" {
		t.Errorf("event[0].skill_resolution: got %v", events[0]["skill_resolution"])
	}
	if events[1]["skill_resolution"] != "fallback-path" {
		t.Errorf("event[1].skill_resolution: got %v", events[1]["skill_resolution"])
	}
}

func TestSubagentStop_TranscriptPath(t *testing.T) {
	ws := createSubagentWorkspace(t)
	transcriptPath := filepath.Join(ws, "transcript.jsonl")
	lines := []string{
		`{"role":"system","content":"Agents must report skill_resolution: injected."}`,
		`{"role":"assistant","result":{"status":"success","skill_resolution":"fallback-registry"}}`,
	}
	if err := os.WriteFile(transcriptPath, []byte(strings.Join(lines, "\n")+"\n"), 0644); err != nil {
		t.Fatal(err)
	}

	stdin, _ := json.Marshal(map[string]any{
		"cwd":             ws,
		"agent_type":      "sdd-verify",
		"timestamp":       "2026-06-10T08:35:00.000Z",
		"transcript_path": transcriptPath,
	})

	r, _ := runSubagentStop(t, stdin)
	if !r.Continue {
		t.Error("continue: got false, want true")
	}
	events := readSubagentEvents(t, ws)
	if len(events) != 1 {
		t.Fatalf("events: got %d, want 1", len(events))
	}
	if events[0]["skill_resolution"] != "fallback-registry" {
		t.Errorf("skill_resolution: got %v", events[0]["skill_resolution"])
	}
}

// REQ-hooks-006: on the codex target, the host names the transcript field
// agent_transcript_path instead of transcript_path. SubagentStop must accept
// it as an alias for the same JSONL-resolution logic.
func TestSubagentStop_AgentTranscriptPathAlias(t *testing.T) {
	ws := createSubagentWorkspace(t)
	transcriptPath := filepath.Join(ws, "transcript.jsonl")
	lines := []string{
		`{"role":"assistant","result":{"status":"success","skill_resolution":"fallback-path"}}`,
	}
	if err := os.WriteFile(transcriptPath, []byte(strings.Join(lines, "\n")+"\n"), 0644); err != nil {
		t.Fatal(err)
	}

	stdin, _ := json.Marshal(map[string]any{
		"cwd":                   ws,
		"agent_type":            "sdd-verify",
		"timestamp":             "2026-06-10T08:40:00.000Z",
		"agent_transcript_path": transcriptPath,
	})

	r, _ := runSubagentStop(t, stdin)
	if !r.Continue {
		t.Error("continue: got false, want true")
	}
	events := readSubagentEvents(t, ws)
	if len(events) != 1 {
		t.Fatalf("events: got %d, want 1", len(events))
	}
	if events[0]["skill_resolution"] != "fallback-path" {
		t.Errorf("skill_resolution: got %v", events[0]["skill_resolution"])
	}
}

// ── transcript_path traversal hardening ──────────────────────────────────────

func TestSubagentStop_TranscriptPathTraversal(t *testing.T) {
	// Build a controlled directory structure shared across sub-tests:
	//   root/
	//     workspace/            ← test CWD for case (a)
	//     secret/
	//       transcript.jsonl    ← real degraded-resolution payload ("fallback-registry")
	//
	// Using the SAME file in both sub-tests proves the gate — not file absence —
	// is the cause of the non-read in case (a).
	root := t.TempDir()
	workspace := filepath.Join(root, "workspace")
	secretDir := filepath.Join(root, "secret")
	if err := os.MkdirAll(workspace, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(secretDir, 0755); err != nil {
		t.Fatal(err)
	}
	secretTranscript := filepath.Join(secretDir, "transcript.jsonl")
	if err := os.WriteFile(secretTranscript, []byte(`{"skill_resolution":"fallback-registry"}`+"\n"), 0644); err != nil {
		t.Fatal(err)
	}

	t.Run("traversal transcript_path rejected even when file exists (discriminating)", func(t *testing.T) {
		// Change CWD to workspace so "../secret/transcript.jsonl" resolves to the real
		// degraded-resolution file written above. The file EXISTS at the traversal target.
		//
		// With the gate: validatePath rejects the relative path (filepath.IsAbs = false)
		// → no readFilePermissive call → resolution = "" → no event emitted.
		//
		// RED proof (if validatePath gate were removed from findResolutionInTranscript):
		//   readFilePermissive("../secret/transcript.jsonl") would succeed (file exists),
		//   findResolutionInJsonLines would return "fallback-registry",
		//   IsDegradedResolution → event written → evPath exists → assertion below FAILS.
		//   This confirms the gate, not file absence, is the cause.
		t.Chdir(workspace)

		traversalPath := filepath.Join("..", "secret", "transcript.jsonl")
		stdin, _ := json.Marshal(map[string]any{
			"cwd":             workspace,
			"agent_type":      "sdd-apply",
			"transcript_path": traversalPath,
			// No inline result — the only resolution source is the transcript file.
		})

		r, code := runSubagentStop(t, stdin)

		if code != 0 {
			t.Errorf("exitCode: got %d, want 0", code)
		}
		if !r.Continue {
			t.Errorf("continue: got false, want true")
		}
		// Gate blocked the read — no event must be emitted.
		// Removing validatePath from findResolutionInTranscript would cause this to FAIL.
		evPath := filepath.Join(workspace, filepath.FromSlash(store.RuntimeEventsRelPath))
		if _, err := os.Stat(evPath); err == nil {
			t.Error("events file must NOT exist: validatePath gate must block traversal before readFilePermissive")
		}
	})

	t.Run("same file via absolute path allows event emission (triangulation)", func(t *testing.T) {
		// The SAME file referenced by its absolute clean path: gate passes, content is
		// read, event is emitted. This proves the gate — not file absence — was the cause
		// in the sub-test above.
		ws := t.TempDir()
		stdin, _ := json.Marshal(map[string]any{
			"cwd":             ws,
			"agent_type":      "sdd-apply",
			"transcript_path": secretTranscript, // absolute path to the same secret transcript
			// No inline result — resolution must come from the transcript file.
		})

		r, code := runSubagentStop(t, stdin)

		if code != 0 {
			t.Errorf("exitCode: got %d, want 0", code)
		}
		if !r.Continue {
			t.Errorf("continue: got false, want true")
		}
		// Gate passes; event must be recorded from the file content.
		events := readSubagentEvents(t, ws)
		if len(events) != 1 {
			t.Fatalf("events: got %d, want 1 (absolute path to same file must be read and event emitted)", len(events))
		}
		if events[0]["skill_resolution"] != "fallback-registry" {
			t.Errorf("skill_resolution: got %v, want fallback-registry", events[0]["skill_resolution"])
		}
	})
}

// ── triangulation ──────────────────────────────────────────────────────────────

// ── traversal-cwd regression guard ────────────────────────────────────────────

func TestSubagentStop_TraversalCwdNonBlocking(t *testing.T) {
	// Isolate with t.Chdir so the "." fallback writes .ospec/ into a temp dir,
	// not into the package source directory (internal/hooks/).
	// Without this isolation the traversal-cwd test contaminates the source tree.
	tmpDir := t.TempDir()
	t.Chdir(tmpDir)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        "../../etc",
		"agent_type": "sdd-apply",
		"result":     map[string]any{"skill_resolution": "fallback-registry"},
	})

	r, code := runSubagentStop(t, stdin)

	if code != 0 {
		t.Errorf("exitCode: got %d, want 0", code)
	}
	if !r.Continue {
		t.Errorf("continue: got false, want true")
	}
	// Negative: the store must NOT have written under the literal traversal path.
	traversalOspec := filepath.Join("../../etc", ".ospec")
	if _, err := os.Stat(traversalOspec); err == nil {
		t.Error(".ospec dir must NOT be created at traversal path ../../etc")
	}
	// Positive: the "." fallback must have written .ospec/ into the hermetic temp dir.
	tmpOspec := filepath.Join(tmpDir, ".ospec")
	if _, err := os.Stat(tmpOspec); err != nil {
		t.Errorf(".ospec fallback must exist in temp CWD (got %v); verify resolveCwd fallback", err)
	}
}

// TestSubagentStop_DriveRootCwdFallback verifies that a Windows drive root passed
// as cwd is rejected by validatePath (4R CRITICAL: root-rejection check) and that
// resolveCwd falls back to "." — writing .ospec into the hermetic temp dir rather
// than at the drive root.
//
// This test is added post-GREEN because a pre-fix (RED) behavior test is not safe:
// in RED state, validatePath would accept "C:\" as a valid cwd, resolveCwd would
// accept it (os.Stat succeeds on a real drive root), and the store would attempt to
// create C:\.ospec — a root write that is harmless only when permission-denied.
// The unit-matrix tests in pathsafe_windows_test.go are the primary discriminating
// RED evidence; this behavior test provides defense-in-depth that the validated
// path reaches resolveCwd and the fallback chain correctly.
func TestSubagentStop_DriveRootCwdFallback(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("drive root cwd test is Windows-specific (C:\\ syntax)")
	}
	// Use hermetic CWD so the "." fallback lands in a temp dir,
	// not in the package source directory.
	tmpDir := t.TempDir()
	t.Chdir(tmpDir)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        `C:\`,
		"agent_type": "sdd-apply",
		"result":     map[string]any{"skill_resolution": "fallback-registry"},
	})

	r, code := runSubagentStop(t, stdin)

	if code != 0 {
		t.Errorf("exitCode: got %d, want 0", code)
	}
	if !r.Continue {
		t.Errorf("continue: got false, want true")
	}
	// Positive: "." fallback must write .ospec into the hermetic temp dir.
	// If root-rejection were absent, resolveCwd would return "C:\" and the
	// store would write there (or fail with EPERM), leaving tmpOspec absent.
	tmpOspec := filepath.Join(tmpDir, ".ospec")
	if _, err := os.Stat(tmpOspec); err != nil {
		t.Errorf(".ospec fallback must exist in hermetic temp CWD (got %v); "+
			"check root-rejection check in validatePath", err)
	}
	// Negative: drive root must NOT have received .ospec writes.
	driveRootOspec := `C:\.ospec`
	if _, err := os.Stat(driveRootOspec); err == nil {
		t.Error(".ospec must NOT be created at C:\\ (drive root cwd must be rejected by validatePath)")
	}
}

// TestSubagentStop_TranscriptIOError verifies that when transcript_path points to a
// directory (valid absolute path that passes validatePath but causes os.ReadFile to
// return a non-ENOENT/EACCES error), the hook surfaces the error via systemMessage
// instead of silently dropping it.
//
// Before the fix: runSubagentStop catches `err == nil` (silent drop); systemMessage
// is empty → test FAILS (RED).
// After the fix: the error is surfaced via systemMessage; continue:true, exit 0 → GREEN.
//
// Note: on POSIX os.ReadFile on a directory returns EISDIR (not ENOENT, not EACCES),
// so readFilePermissive propagates it. On Windows the error is ERROR_INVALID_FUNCTION
// (not caught by os.IsPermission), so readFilePermissive also propagates it — the same
// t.TempDir() trigger works on both platforms.
func TestSubagentStop_TranscriptIOError(t *testing.T) {
	ws := t.TempDir()
	transcriptDir := t.TempDir() // directory, not a file — os.ReadFile returns I/O error

	stdin, _ := json.Marshal(map[string]any{
		"cwd":             ws,
		"agent_type":      "sdd-apply",
		"transcript_path": transcriptDir,
	})

	r, code := runSubagentStop(t, stdin)

	if code != 0 {
		t.Errorf("exitCode: got %d, want 0", code)
	}
	if !r.Continue {
		t.Errorf("continue: got false, want true")
	}
	if r.SystemMessage == "" {
		t.Error("systemMessage: empty, want non-empty for transcript I/O error (silent-drop bug not fixed)")
	}
}

// ── Result Envelope extraction/validation/persistence (C5) ──────────────────
// Cases mirror scripts/hooks/subagent-stop.test.js in intent.

const stateWithEmptyDesignSummary = "change: strict-result-envelope\n" +
	"status: applying\n" +
	"phases:\n" +
	"  design:\n" +
	"    status: done\n" +
	"    artifact: \"openspec/changes/strict-result-envelope/design.md\"\n" +
	"    summary: \"\"\n"

const stateWithNonEmptyDesignSummary = "change: strict-result-envelope\n" +
	"status: applying\n" +
	"phases:\n" +
	"  design:\n" +
	"    status: done\n" +
	"    artifact: \"openspec/changes/strict-result-envelope/design.md\"\n" +
	"    summary: \"Already written by the agent.\"\n"

const stateWithEmptySpecSummary = "change: strict-result-envelope\n" +
	"status: planning\n" +
	"phases:\n" +
	"  spec:\n" +
	"    status: done\n" +
	"    artifact: \"openspec/changes/strict-result-envelope/specs/**/spec.md\"\n" +
	"    summary: \"\"\n"

func buildFenceText(envelope map[string]any) string {
	b, _ := json.Marshal(envelope)
	return "Some prose the agent wrote.\n\n```json:result-envelope\n" + string(b) + "\n```\n"
}

func validSubagentEnvelope() map[string]any {
	return map[string]any{
		"status":            "success",
		"executive_summary": "Diseñó el flujo de persistencia del envelope.",
		"artifacts":         []any{"openspec/changes/strict-result-envelope/design.md"},
		"next_recommended":  "sdd-tasks",
		"risks":             "None",
		"skill_resolution":  "injected",
		"key_decisions":     []any{"Fill-gap merge sobre last-writer-wins"},
	}
}

func validSpecSubagentEnvelope() map[string]any {
	envelope := validSubagentEnvelope()
	envelope["residual_ambiguity"] = false
	envelope["public_contract_questions"] = []any{}
	envelope["conflicting_requirements"] = []any{}
	envelope["missing_acceptance_criteria"] = []any{}
	return envelope
}

func createChangeWorkspace(t *testing.T, stateContent string) (workspace, statePath string) {
	t.Helper()
	workspace = t.TempDir()
	changeDir := filepath.Join(workspace, "openspec", "changes", "strict-result-envelope")
	if err := os.MkdirAll(changeDir, 0755); err != nil {
		t.Fatal(err)
	}
	statePath = filepath.Join(changeDir, "state.yaml")
	if err := os.WriteFile(statePath, []byte(stateContent), 0644); err != nil {
		t.Fatal(err)
	}
	return workspace, statePath
}

func TestSubagentStop_SharedCases(t *testing.T) {
	data, err := os.ReadFile(filepath.Join("..", "testdata", "subagent-stop", "cases.json"))
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, Warning, Status, Summary string
		Input, EmojiEnvelope           map[string]any
		Transcript                     []json.RawMessage
		OutputTokens                   *int
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, tc := range cases {
		t.Run(tc.Name, func(t *testing.T) {
			workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
			input := tc.Input
			input["cwd"] = workspace
			if _, ok := input["agent_type"]; !ok {
				input["agent_type"] = "sdd-design"
			}
			if tc.Transcript != nil {
				file := filepath.Join(workspace, "agent.jsonl")
				var lines strings.Builder
				for _, line := range tc.Transcript {
					fmt.Fprintln(&lines, string(line))
				}
				if err := os.WriteFile(file, []byte(lines.String()), 0600); err != nil {
					t.Fatal(err)
				}
				input["agent_transcript_path"] = file
			}
			if tc.EmojiEnvelope != nil {
				tc.EmojiEnvelope["executive_summary"] = "a" + strings.Repeat("🙂", 170)
				input["output"] = buildFenceText(tc.EmojiEnvelope)
				tc.Summary = "a" + strings.Repeat("🙂", 159)
			}
			stdin, err := json.Marshal(input)
			if err != nil {
				t.Fatal(err)
			}
			result, code := runSubagentStop(t, stdin)
			if code != 0 || !result.Continue || (result.SystemMessage != "") != (tc.Warning != "") {
				t.Fatalf("exit %d, respuesta %+v, aviso esperado %q", code, result, tc.Warning)
			}
			if tc.Warning != "" {
				events := readSubagentEvents(t, workspace)
				if len(events) != 1 || events[0]["skill_resolution"] != tc.Warning || events[0]["agent"] != "sdd-design" {
					t.Fatalf("eventos: %v", events)
				}
				if _, err := time.Parse(time.RFC3339Nano, fmt.Sprint(events[0]["timestamp"])); err != nil {
					t.Fatal(err)
				}
			}
			costs := readPhaseCosts(t, workspace, "strict-result-envelope")
			if len(costs) != 1 || costs[0].Status != tc.Status {
				t.Fatalf("costes: %+v, estado esperado %s", costs, tc.Status)
			}
			if tc.OutputTokens != nil {
				_, present := input["result"]
				fields := costs[0].CostObservability["field_presence"].(map[string]any)
				if costs[0].EstimatedOutputTokens != *tc.OutputTokens || fields["output"] != present {
					t.Errorf("coste de salida: %+v", costs[0])
				}
			}
			state, err := os.ReadFile(statePath)
			if err != nil {
				t.Fatal(err)
			}
			if tc.Summary == "" {
				if string(state) != stateWithEmptyDesignSummary {
					t.Errorf("cambio inesperado de estado: %s", state)
				}
			} else if !strings.Contains(string(state), "revision: 1\n") || !strings.Contains(string(state), `    summary: "`+tc.Summary+`"`) {
				t.Errorf("proyección incorrecta: %s", state)
			}
		})
	}
}

func TestSubagentStop_AmbiguousActiveChangesSkipChangeScopedObservability(t *testing.T) {
	workspace := t.TempDir()
	statePaths := make([]string, 0, 2)
	for _, changeName := range []string{"first", "second"} {
		changeDir := filepath.Join(workspace, "openspec", "changes", changeName)
		if err := os.MkdirAll(changeDir, 0755); err != nil {
			t.Fatal(err)
		}
		statePath := filepath.Join(changeDir, "state.yaml")
		state := strings.Replace(stateWithEmptyDesignSummary, "strict-result-envelope", changeName, 1)
		if err := os.WriteFile(statePath, []byte(state), 0644); err != nil {
			t.Fatal(err)
		}
		statePaths = append(statePaths, statePath)
	}

	before := make([]string, len(statePaths))
	for i, statePath := range statePaths {
		data, err := os.ReadFile(statePath)
		if err != nil {
			t.Fatal(err)
		}
		before[i] = string(data)
	}
	stdin, err := json.Marshal(map[string]any{
		"cwd":        workspace,
		"timestamp":  "2026-09-26T10:00:00Z",
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	if err != nil {
		t.Fatal(err)
	}

	result, code := runSubagentStop(t, stdin)
	if code != 0 || !result.Continue || result.SystemMessage != "" {
		t.Fatalf("ambiguous dispatch must preserve hook stdout, code=%d result=%+v", code, result)
	}
	for i, statePath := range statePaths {
		after, err := os.ReadFile(statePath)
		if err != nil {
			t.Fatal(err)
		}
		if string(after) != before[i] {
			t.Fatalf("ambiguous dispatch must not mutate %s:\nbefore:\n%s\nafter:\n%s", statePath, before[i], after)
		}
	}
	if _, err := os.Stat(filepath.Join(workspace, ".ospec", "session")); !os.IsNotExist(err) {
		t.Fatalf("ambiguous dispatch must not append phase costs, stat error=%v", err)
	}
	events := readSubagentEvents(t, workspace)
	if len(events) != 1 {
		t.Fatalf("runtime audit events: got %d, want 1", len(events))
	}
	event := events[0]
	for field, want := range map[string]any{
		"timestamp":      "2026-09-26T10:00:00Z",
		"agent":          "sdd-design",
		"event_type":     "subagent-stop-audit",
		"action":         "skip-change-scoped-observability",
		"reason":         "ambiguous-active-change",
		"authentication": "none",
	} {
		if event[field] != want {
			t.Errorf("audit event %s: got %v, want %v", field, event[field], want)
		}
	}
	if _, guessedChange := event["change"]; guessedChange {
		t.Errorf("audit event must not guess a change: %#v", event)
	}
}

func TestSubagentStop_SingleActiveChangeRetainsProjectionAndPhaseCost(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	stdin, err := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"status":     "success",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	if err != nil {
		t.Fatal(err)
	}

	result, code := runSubagentStop(t, stdin)
	if code != 0 || !result.Continue || result.SystemMessage != "" {
		t.Fatalf("single-active dispatch must preserve hook stdout, code=%d result=%+v", code, result)
	}
	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(after), `summary: "Diseñó el flujo de persistencia del envelope."`) {
		t.Fatalf("single active change must retain envelope projection: %s", after)
	}
	if records := readPhaseCosts(t, workspace, "strict-result-envelope"); len(records) != 1 {
		t.Fatalf("single active change phase costs: got %d, want 1", len(records))
	}
}

func TestSubagentStop_NoActiveChangeRetainsNoOp(t *testing.T) {
	workspace := t.TempDir()
	stdin, err := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	if err != nil {
		t.Fatal(err)
	}

	result, code := runSubagentStop(t, stdin)
	if code != 0 || !result.Continue || result.SystemMessage != "" {
		t.Fatalf("no-active dispatch must preserve hook stdout, code=%d result=%+v", code, result)
	}
	if _, err := os.Stat(filepath.Join(workspace, ".ospec")); !os.IsNotExist(err) {
		t.Fatalf("no-active dispatch must not create change-scoped artifacts, stat error=%v", err)
	}
}

func TestSubagentStop_ProjectsEnvelopeWithReducerParity(t *testing.T) {
	blockedEnvelope := validSubagentEnvelope()
	blockedEnvelope["status"] = "blocked"
	blockedEnvelope["blocker_type"] = "design-mismatch"
	blockedEnvelope["question_gate"] = map[string]any{
		"reason": "The implementation contradicts the approved design.",
		"questions": []any{map[string]any{
			"header":   "Resolve design mismatch",
			"question": "Should the implementation follow the approved design?",
			"options":  []any{map[string]any{"label": "follow-design"}},
		}},
	}
	partialEnvelope := validSubagentEnvelope()
	partialEnvelope["status"] = "partial"
	verifyFailureEnvelope := validSubagentEnvelope()
	verifyFailureEnvelope["verify_outcome"] = "FAIL"

	cases := []struct {
		name     string
		phase    string
		state    string
		envelope map[string]any
		want     []string
		replay   bool
	}{
		{
			name:     "success advances state and records a replay hash",
			phase:    "design",
			state:    stateWithEmptyDesignSummary,
			envelope: validSubagentEnvelope(),
			want: []string{
				"revision: 1",
				"last_updated:",
				"last_payload_hash:",
				`summary: "Diseñó el flujo de persistencia del envelope."`,
			},
			replay: true,
		},
		{
			name:  "blocked envelope records blocking question",
			phase: "apply",
			state: "change: strict-result-envelope\nstatus: applying\nphases:\n" +
				"  apply:\n    status: pending\n    artifact: \"openspec/changes/strict-result-envelope/apply-progress.md\"\n    summary: \"\"\n",
			envelope: blockedEnvelope,
			want: []string{
				"status: blocked",
				"revision: 1",
				"blocking_questions:",
				`- "Should the implementation follow the approved design?"`,
				"blocker_type: design-mismatch",
			},
		},
		{
			name:     "partial apply remains applying",
			phase:    "apply",
			state:    "change: strict-result-envelope\nstatus: ready-for-apply\nphases:\n  apply:\n    status: pending\n",
			envelope: partialEnvelope,
			want: []string{
				"status: applying",
				"    status: partial",
			},
		},
		{
			name:     "failed verification blocks state",
			phase:    "verify",
			state:    "change: strict-result-envelope\nstatus: ready-for-verify\nphases:\n  verify:\n    status: pending\n",
			envelope: verifyFailureEnvelope,
			want: []string{
				"status: blocked",
				"    status: done",
				`verdict: "FAIL"`,
				"blocking_questions:",
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			workspace, statePath := createChangeWorkspace(t, tc.state)
			stdin, err := json.Marshal(map[string]any{
				"cwd":        workspace,
				"agent_type": "sdd-" + tc.phase,
				"result":     buildFenceText(tc.envelope),
			})
			if err != nil {
				t.Fatal(err)
			}

			result, code := runSubagentStop(t, stdin)
			if code != 0 || !result.Continue {
				t.Fatalf("hook must fail safe, code=%d result=%+v", code, result)
			}
			after, err := os.ReadFile(statePath)
			if err != nil {
				t.Fatal(err)
			}
			for _, want := range tc.want {
				if !strings.Contains(string(after), want) {
					t.Errorf("projected state missing %q:\n%s", want, after)
				}
			}

			if tc.replay {
				first := string(after)
				result, code := runSubagentStop(t, stdin)
				if code != 0 || !result.Continue {
					t.Fatalf("replayed hook must fail safe, code=%d result=%+v", code, result)
				}
				replayed, err := os.ReadFile(statePath)
				if err != nil {
					t.Fatal(err)
				}
				if string(replayed) != first {
					t.Errorf("identical envelope replay must be a byte-for-byte no-op:\nfirst:\n%s\nreplayed:\n%s", first, replayed)
				}
			}
		})
	}
}

func TestSubagentStop_MalformedSequenceScalarStatePreservesBytesAndFailsSafe(t *testing.T) {
	before := "change: example\n" +
		"status: planning\n" +
		"phases:\n" +
		"  design:\n" +
		"    status: pending\n" +
		"    key_decisions:\n" +
		"      - \"unterminated\n"
	workspace, statePath := createChangeWorkspace(t, before)
	stdin, err := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	if err != nil {
		t.Fatal(err)
	}

	output, code := hooks.Dispatch([]string{"subagent-stop"}, stdin)
	if code != 0 || string(output) != `{"continue":true}` {
		t.Fatalf("malformed state must emit the fail-safe continuation, code=%d output=%q", code, output)
	}
	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != before {
		t.Fatalf("malformed sequence scalar must preserve state bytes:\nbefore=%q\nafter=%q", before, after)
	}
}

func TestSubagentStop_ProjectionLockFailureIsFailSafe(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	if err := os.WriteFile(statePath+".lock", []byte("contended"), 0600); err != nil {
		t.Fatal(err)
	}
	stdin, err := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	if err != nil {
		t.Fatal(err)
	}
	out, code := hooks.Dispatch([]string{"subagent-stop"}, stdin)
	if code != 0 || string(out) != `{"continue":true}` {
		t.Fatalf("projection failure must emit exactly the fail-safe hook output, code=%d output=%q", code, out)
	}
	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Fatalf("contended projection must leave state untouched:\n%s", after)
	}
}

func TestProjectPhaseCompletion_CASConflictKeepsState(t *testing.T) {
	workspace := t.TempDir()
	statePath := filepath.Join(workspace, "state.yaml")
	before := "change: strict-result-envelope\nstatus: applying\nrevision: 4\nphases:\n  design:\n    status: pending\n"
	if err := os.WriteFile(statePath, []byte(before), 0644); err != nil {
		t.Fatal(err)
	}
	staleRevision := 3
	result := hooks.ProjectPhaseCompletion(statePath, "design", validSubagentEnvelope(), &staleRevision)
	if result.OK || result.Outcome != "cas-conflict" || result.Code != "cas_conflict" {
		t.Fatalf("expected a CAS conflict, got %+v", result)
	}
	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != before {
		t.Fatalf("CAS conflict must not mutate state:\nbefore:\n%s\nafter:\n%s", before, after)
	}
}

func TestSubagentStop_PersistsValidEnvelopeFence(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `summary: "Diseñó el flujo de persistencia del envelope."`) {
		t.Errorf("expected summary to be persisted, got:\n%s", updated)
	}
	if !strings.Contains(string(updated), `- "Fill-gap merge sobre last-writer-wins"`) {
		t.Errorf("expected key_decisions to be persisted, got:\n%s", updated)
	}
}

func TestSubagentStop_SuccessfulSpecWithoutAmbiguitySignalsDoesNotPersist(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptySpecSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-spec",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)

	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptySpecSummary {
		t.Errorf("invalid successful spec envelope must not be persisted, got:\n%s", after)
	}
}

func TestSubagentStop_SpacedSpecMetadataCanonicalizesForValidAndInvalidPersistence(t *testing.T) {
	validWorkspace, validStatePath := createChangeWorkspace(t, stateWithEmptySpecSummary)
	validInput, _ := json.Marshal(map[string]any{
		"cwd":        validWorkspace,
		"agent_type": "sdd-spec ",
		"result":     buildFenceText(validSpecSubagentEnvelope()),
	})
	runSubagentStop(t, validInput)
	validState, err := os.ReadFile(validStatePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(validState), `summary: "Diseñó`) {
		t.Fatalf("valid spaced spec metadata must persist under spec: %s", validState)
	}

	invalidWorkspace, invalidStatePath := createChangeWorkspace(t, stateWithEmptySpecSummary)
	invalidInput, _ := json.Marshal(map[string]any{
		"cwd":        invalidWorkspace,
		"agent_type": "sdd-spec ",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, invalidInput)
	invalidState, err := os.ReadFile(invalidStatePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(invalidState) != stateWithEmptySpecSummary {
		t.Fatalf("invalid spaced spec envelope must not persist: %s", invalidState)
	}
}

func TestSubagentStop_WhitespaceAgentTypeFallsBackToAgentNameForPersistence(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptySpecSummary)
	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "   ",
		"agent_name": "sdd-spec",
		"result":     buildFenceText(validSpecSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)
	state, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(state), `summary: "Diseñó`) {
		t.Fatalf("Go must fall back to agent_name: %s", state)
	}
}

func TestSubagentStop_MissingFenceDoesNotWriteState(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     "Just prose, no fence at all. skill_resolution: injected.",
	})
	r, _ := runSubagentStop(t, stdin)

	if !r.Continue {
		t.Error("continue: got false, want true")
	}
	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Errorf("state.yaml must be untouched, got:\n%s", after)
	}
}

func TestSubagentStop_MalformedFenceDoesNotWriteState(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     "```json:result-envelope\n{ not valid json\n```",
	})
	runSubagentStop(t, stdin)

	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Errorf("state.yaml must be untouched for a malformed fence, got:\n%s", after)
	}
}

func TestSubagentStop_MissingRequiredFieldFenceDoesNotWriteState(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	envelope := validSubagentEnvelope()
	delete(envelope, "status")

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(envelope),
	})
	runSubagentStop(t, stdin)

	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Errorf("state.yaml must be untouched for a schema-invalid fence, got:\n%s", after)
	}
}

func TestSubagentStop_ProjectsDistinctEnvelopeOverLegacySummary(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithNonEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)

	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(after), `summary: "Diseñó el flujo de persistencia del envelope."`) || !strings.Contains(string(after), "last_payload_hash:") {
		t.Errorf("a distinct legacy completion must receive reducer projection and replay protection, got:\n%s", after)
	}
}

func TestSubagentStop_NoActiveChangeIsSafeNoOp(t *testing.T) {
	workspace := t.TempDir()

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	r, code := runSubagentStop(t, stdin)

	if code != 0 {
		t.Errorf("exitCode: got %d, want 0", code)
	}
	if !r.Continue {
		t.Error("continue: got false, want true")
	}
	if _, err := os.Stat(filepath.Join(workspace, "openspec")); err == nil {
		t.Error("openspec dir must not be created as a side effect")
	}
}

func TestSubagentStop_NonSddAgentTypeIsIgnored(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "Plan",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)

	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Errorf("state.yaml must be byte-for-byte untouched for a non-sdd-* agent_type, got:\n%s", after)
	}
}

func TestSubagentStop_MixedKeyDecisionsOnlyPersistsStrings(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	envelope := validSubagentEnvelope()
	envelope["key_decisions"] = []any{"A real decision", float64(42), map[string]any{"nested": true}, "Another real decision", nil}

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(envelope),
	})
	runSubagentStop(t, stdin)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `- "A real decision"`) || !strings.Contains(string(updated), `- "Another real decision"`) {
		t.Errorf("expected the string entries to be persisted, got:\n%s", updated)
	}
	if strings.Contains(string(updated), `- "42"`) || strings.Contains(string(updated), `- "nested"`) {
		t.Errorf("expected non-string key_decisions entries to be dropped, not stringified, got:\n%s", updated)
	}
}

func TestSubagentStop_SiblingFencesResolveLastSiblingWins(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	firstEnvelope := validSubagentEnvelope()
	firstEnvelope["executive_summary"] = "First sibling fence — must lose."
	secondEnvelope := validSubagentEnvelope()
	secondEnvelope["executive_summary"] = "Second sibling fence — must win."

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result": map[string]any{
			"a_first":  buildFenceText(firstEnvelope),
			"b_second": buildFenceText(secondEnvelope),
		},
	})
	runSubagentStop(t, stdin)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `summary: "Second sibling fence — must win."`) {
		t.Errorf("expected last-sibling-wins semantics (matching FindStructuredResolution), got:\n%s", updated)
	}
	if strings.Contains(string(updated), "First sibling fence") {
		t.Errorf("the losing sibling fence must not be persisted, got:\n%s", updated)
	}
}

// ── persistPhaseCost (REQ-hooks-001, Phase 2) ─────────────────────────────────

type phaseCostRecord struct {
	Phase                     string         `json:"phase"`
	Agent                     string         `json:"agent"`
	EstimatedPromptTokens     int            `json:"estimated_prompt_tokens"`
	EstimatedArtifactTokens   int            `json:"estimated_artifact_tokens"`
	EstimatedToolOutputTokens int            `json:"estimated_tool_output_tokens"`
	EstimatedOutputTokens     int            `json:"estimated_output_tokens"`
	DurationMs                int            `json:"duration_ms"`
	ModelTier                 string         `json:"model_tier"`
	Status                    string         `json:"status"`
	TS                        string         `json:"ts"`
	HostBinding               map[string]any `json:"host_binding"`
	CostObservability         map[string]any `json:"cost_observability"`
}

func readPhaseCosts(t *testing.T, workspace, changeName string) []phaseCostRecord {
	t.Helper()
	costPath := filepath.Join(workspace, ".ospec", "session", changeName, "phase-costs.jsonl")
	data, err := os.ReadFile(costPath)
	if err != nil {
		t.Fatalf("read phase-costs.jsonl: %v", err)
	}
	var records []phaseCostRecord
	for _, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
		if line == "" {
			continue
		}
		var r phaseCostRecord
		if err := json.Unmarshal([]byte(line), &r); err != nil {
			t.Fatalf("parse phase-cost line: %v; line=%q", err, line)
		}
		records = append(records, r)
	}
	return records
}

func TestSubagentStop_PersistPhaseCost_WritesRecordForActiveChange(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"status":     "success",
		"result":     "A prose result with no envelope fence.",
	})
	runSubagentStop(t, stdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 {
		t.Fatalf("records: got %d, want 1", len(records))
	}
	if records[0].Phase != "design" {
		t.Errorf("phase: got %q, want %q", records[0].Phase, "design")
	}
	if records[0].Agent != "sdd-design" {
		t.Errorf("agent: got %q, want %q", records[0].Agent, "sdd-design")
	}
	if records[0].Status != "success" {
		t.Errorf("status: got %q, want %q", records[0].Status, "success")
	}
	if records[0].EstimatedOutputTokens <= 0 {
		t.Errorf("estimated_output_tokens: got %d, want > 0", records[0].EstimatedOutputTokens)
	}
	if records[0].TS == "" {
		t.Error("ts: empty, want a timestamp")
	}
	observability := records[0].CostObservability
	if observability["reason"] != "cost-fields-unavailable" {
		t.Fatalf("fallback reason: got %#v, want cost-fields-unavailable", observability)
	}
	presence, ok := observability["field_presence"].(map[string]any)
	if !ok || presence["output"] != true || presence["prompt"] != false {
		t.Fatalf("unexpected redacted field presence: %#v", observability)
	}
	if _, leaked := observability["result"]; leaked {
		t.Fatal("cost observability must not include result payload")
	}
}

func TestSubagentStop_PersistPhaseCost_ReadsCodexTokenCountFromRoot(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	rootTranscript := filepath.Join(workspace, ".eval-capture", "codex-events.jsonl")
	if err := os.MkdirAll(filepath.Dir(rootTranscript), 0755); err != nil {
		t.Fatal(err)
	}
	content := strings.Join([]string{
		`{"type":"thread.started","thread_id":"root-session"}`,
		`{"type":"event_msg","payload":{"type":"token_count","info":{"last_token_usage":{"input_tokens":321,"cached_input_tokens":100,"output_tokens":27,"reasoning_output_tokens":4,"total_tokens":348}}}}`,
		"",
	}, "\n")
	if err := os.WriteFile(rootTranscript, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("OSPEC_CODEX_EVENTS_PATH", rootTranscript)
	t.Setenv("OSPEC_BENCHMARK_RUN_ID", "root-run")

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"session_id": "root-session",
		"status":     "success",
	})
	runSubagentStop(t, stdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 {
		t.Fatalf("records: got %d, want 1", len(records))
	}
	if records[0].EstimatedPromptTokens != 321 || records[0].EstimatedOutputTokens != 27 {
		t.Fatalf("root token_count not normalized: prompt=%d output=%d", records[0].EstimatedPromptTokens, records[0].EstimatedOutputTokens)
	}
	if records[0].CostObservability["reason"] != "codex-token-count-observed" {
		t.Fatalf("unexpected observability: %#v", records[0].CostObservability)
	}
}

func TestSubagentStop_PhaseCostDiagnostic_NoActiveChangeIsRedacted(t *testing.T) {
	workspace := t.TempDir()
	input := map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     "sensitive transcript content must not appear in diagnostics",
	}

	diagnostic := hooks.PhaseCostDiagnostic(input, workspace)
	if diagnostic["reason"] != "no-active-change" || diagnostic["phase"] != "design" {
		t.Fatalf("unexpected phase-cost diagnostic: %#v", diagnostic)
	}
	encoded, err := json.Marshal(diagnostic)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encoded), "sensitive transcript content") {
		t.Fatalf("diagnostic leaked payload content: %s", encoded)
	}
}

func TestSubagentStop_PersistPhaseCost_PrefersEnvelopeStatus(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	envelope := validSubagentEnvelope()
	envelope["status"] = "partial"

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-apply",
		"status":     "top-level-status-must-lose",
		"result":     buildFenceText(envelope),
	})
	runSubagentStop(t, stdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 {
		t.Fatalf("records: got %d, want 1", len(records))
	}
	if records[0].Phase != "apply" {
		t.Errorf("phase: got %q, want %q", records[0].Phase, "apply")
	}
	if records[0].Status != "partial" {
		t.Errorf("status: got %q, want %q (envelope status must win over top-level input.status)", records[0].Status, "partial")
	}
}

func TestSubagentStop_PersistPhaseCost_RejectsSpecStatusWithoutAmbiguitySignals(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptySpecSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-spec",
		"status":     "blocked",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 || records[0].Status != "blocked" {
		t.Fatalf("invalid spec envelope status must not win: %+v", records)
	}
}

func TestSubagentStop_PersistPhaseCost_FailsClosedForInvalidSpacedSpec(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptySpecSummary)
	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-spec ",
		"status":     "success",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 || records[0].Phase != "spec" || records[0].Status != "blocked" {
		t.Fatalf("invalid spaced spec telemetry must fail closed: %+v", records)
	}
}

func TestSubagentStop_PersistPhaseCost_WhitespaceAgentTypeFallsBackToAgentName(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptySpecSummary)
	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "   ",
		"agent_name": "sdd-spec",
		"status":     "success",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, stdin)
	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 || records[0].Phase != "spec" || records[0].Status != "blocked" {
		t.Fatalf("Go whitespace fallback parity failed: %+v", records)
	}
}

func TestSubagentStop_PersistPhaseCost_SpacedValidSpecAndGenericNonSpecRemainCompatible(t *testing.T) {
	specWorkspace, _ := createChangeWorkspace(t, stateWithEmptySpecSummary)
	specInput, _ := json.Marshal(map[string]any{
		"cwd":        specWorkspace,
		"agent_type": "sdd-spec ",
		"status":     "blocked",
		"result":     buildFenceText(validSpecSubagentEnvelope()),
	})
	runSubagentStop(t, specInput)
	specRecords := readPhaseCosts(t, specWorkspace, "strict-result-envelope")
	if len(specRecords) != 1 || specRecords[0].Status != "success" {
		t.Fatalf("valid spaced spec envelope status must win: %+v", specRecords)
	}

	designWorkspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	designInput, _ := json.Marshal(map[string]any{
		"cwd":        designWorkspace,
		"agent_type": "sdd-design ",
		"status":     "blocked",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	runSubagentStop(t, designInput)
	designRecords := readPhaseCosts(t, designWorkspace, "strict-result-envelope")
	if len(designRecords) != 1 || designRecords[0].Status != "success" {
		t.Fatalf("generic non-spec envelope status changed: %+v", designRecords)
	}
}

func TestSubagentStop_PersistPhaseCost_HostBindingAliases(t *testing.T) {
	for _, tc := range []struct {
		name, sessionKey, transcriptKey string
	}{
		{"session and agent transcript", "session_id", "agent_transcript_path"},
		{"thread and transcript", "thread_id", "transcript_path"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
			transcript := filepath.Join(workspace, "agent.jsonl")
			if err := os.WriteFile(transcript, []byte("host transcript bytes"), 0644); err != nil {
				t.Fatal(err)
			}
			input := map[string]any{"cwd": workspace, "agent_type": "sdd-apply", "status": "success"}
			input[tc.sessionKey] = "thread-live"
			input[tc.transcriptKey] = transcript
			stdin, _ := json.Marshal(input)
			runSubagentStop(t, stdin)

			record := readPhaseCosts(t, workspace, "strict-result-envelope")[0]
			if record.HostBinding["session_id"] != "thread-live" {
				t.Fatalf("session alias not normalized: %#v", record.HostBinding)
			}
			if record.HostBinding["transcript_source"] != "agent-transcript" {
				t.Fatalf("unexpected transcript source: %#v", record.HostBinding)
			}
			if hash, _ := record.HostBinding["transcript_sha256"].(string); len(hash) != 64 {
				t.Fatalf("missing transcript hash: %#v", record.HostBinding)
			}
		})
	}
}

func TestSubagentStop_PersistPhaseCost_UnsupportedHostBindingIsExplicit(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	stdin, _ := json.Marshal(map[string]any{
		"cwd": workspace, "agent_type": "sdd-apply", "session_id": "session-only",
	})
	runSubagentStop(t, stdin)
	record := readPhaseCosts(t, workspace, "strict-result-envelope")[0]
	if record.HostBinding["status"] != "unsupported-host-binding" || record.HostBinding["session_id"] != "session-only" {
		t.Fatalf("unsupported binding must remain attributable and fail-closed: %#v", record.HostBinding)
	}
}

func TestSubagentStop_PersistPhaseCost_CodexEventsPrefixBinding(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	captureDir := filepath.Join(workspace, ".eval-capture")
	if err := os.MkdirAll(captureDir, 0755); err != nil {
		t.Fatal(err)
	}
	transcript := filepath.Join(captureDir, "codex-events.jsonl")
	complete := []byte("{\"type\":\"thread.started\",\"thread_id\":\"root-session\"}\n{\"type\":\"item.completed\"}\n")
	if err := os.WriteFile(transcript, append(append([]byte{}, complete...), []byte("{\"type\":\"partial")...), 0644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("OSPEC_CODEX_EVENTS_PATH", transcript)
	t.Setenv("OSPEC_BENCHMARK_RUN_ID", "run-live")
	stdin, _ := json.Marshal(map[string]any{
		"cwd": workspace, "agent_type": "sdd-apply", "session_id": "root-session", "status": "success",
	})
	runSubagentStop(t, stdin)
	record := readPhaseCosts(t, workspace, "strict-result-envelope")[0]
	binding := record.HostBinding
	if binding["transcript_source"] != "codex-events" || binding["binding_scope"] != "prefix" || binding["session_id"] != "root-session" {
		t.Fatalf("unexpected root binding: %#v", binding)
	}
	if got := int(binding["transcript_prefix_bytes"].(float64)); got != len(complete) {
		t.Fatalf("prefix bytes: got %d want %d", got, len(complete))
	}
	wantHash := fmt.Sprintf("%x", sha256.Sum256(complete))
	if binding["transcript_prefix_sha256"] != wantHash {
		t.Fatalf("prefix hash mismatch: %#v", binding)
	}
	if binding["status"] != "supported-observable-binding" || binding["authentication"] != "none" {
		t.Fatalf("observable binding metadata is incorrect: %#v", binding)
	}
}

func TestSubagentStop_PersistPhaseCost_RejectsInjectedCodexEventsPath(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	outside := filepath.Join(workspace, "outside.jsonl")
	if err := os.WriteFile(outside, []byte("{\"type\":\"thread.started\",\"thread_id\":\"root-session\"}\n"), 0644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("OSPEC_CODEX_EVENTS_PATH", outside)
	stdin, _ := json.Marshal(map[string]any{
		"cwd": workspace, "agent_type": "sdd-apply", "session_id": "root-session", "status": "success",
	})
	runSubagentStop(t, stdin)
	binding := readPhaseCosts(t, workspace, "strict-result-envelope")[0].HostBinding
	if binding["status"] != "unsupported-host-binding" || binding["transcript_source"] != nil {
		t.Fatalf("injected path must fail closed: %#v", binding)
	}
}

func TestSubagentStop_PersistPhaseCost_RejectsAmbiguousCodexEvents(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	captureDir := filepath.Join(workspace, ".eval-capture")
	if err := os.MkdirAll(captureDir, 0755); err != nil {
		t.Fatal(err)
	}
	transcript := filepath.Join(captureDir, "codex-events.jsonl")
	if err := os.WriteFile(transcript, []byte("{\"type\":\"thread.started\",\"thread_id\":\"one\"}\n{\"type\":\"thread.started\",\"thread_id\":\"two\"}\n"), 0644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("OSPEC_CODEX_EVENTS_PATH", transcript)
	t.Setenv("OSPEC_BENCHMARK_RUN_ID", "run-live")
	stdin, _ := json.Marshal(map[string]any{"cwd": workspace, "agent_type": "sdd-apply", "status": "success"})
	runSubagentStop(t, stdin)
	binding := readPhaseCosts(t, workspace, "strict-result-envelope")[0].HostBinding
	if binding["status"] != "unsupported-host-binding" {
		t.Fatalf("ambiguous stream must fail closed: %#v", binding)
	}
}

func TestSubagentStop_PersistPhaseCost_NoActiveChangeIsSafeNoOp(t *testing.T) {
	workspace := t.TempDir()

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     "Some result text.",
	})
	runSubagentStop(t, stdin)

	if _, err := os.Stat(filepath.Join(workspace, ".ospec", "session")); err == nil {
		t.Error(".ospec/session must NOT exist when no active change resolves")
	}
}

func TestSubagentStop_PersistPhaseCost_IgnoresNonSddAgent(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "Plan",
		"result":     "Some result text.",
	})
	runSubagentStop(t, stdin)

	costPath := filepath.Join(workspace, ".ospec", "session", "strict-result-envelope", "phase-costs.jsonl")
	if _, err := os.Stat(costPath); err == nil {
		t.Error("phase-costs.jsonl must NOT be created for a non-sdd-* agent")
	}
}

// TestSubagentStop_PersistPhaseCost_CanonicalizesHostPrefixedSddAgent asserts
// the prefixed-name regression case (REQ-agent-identity-003, REQ-hooks-001):
// a `plugin-host:sdd-spec` dispatch must produce the same normalized row as
// the bare `sdd-spec` name (paridad byte de campos normalizados con el caso
// JS "regresión prefijo").
func TestSubagentStop_PersistPhaseCost_CanonicalizesHostPrefixedSddAgent(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	bareStdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-spec",
		"status":     "success",
		"result":     "bare name dispatch",
	})
	runSubagentStop(t, bareStdin)
	prefixedStdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "plugin-host:sdd-spec",
		"status":     "success",
		"result":     "prefixed dispatch",
	})
	runSubagentStop(t, prefixedStdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 2 {
		t.Fatalf("records: got %d, want 2", len(records))
	}
	if records[0].Phase != "spec" || records[0].Agent != "sdd-spec" {
		t.Errorf("bare row: got phase=%q agent=%q, want spec/sdd-spec", records[0].Phase, records[0].Agent)
	}
	if records[1].Phase != records[0].Phase || records[1].Agent != records[0].Agent {
		t.Errorf("prefixed row must be identical to bare row: got phase=%q agent=%q, want phase=%q agent=%q",
			records[1].Phase, records[1].Agent, records[0].Phase, records[0].Agent)
	}
}

// TestSubagentStop_PersistPhaseCost_CanonicalizesHostPrefixedReviewAgent
// mirrors the JS `host:review-runtime` dispatch case.
func TestSubagentStop_PersistPhaseCost_CanonicalizesHostPrefixedReviewAgent(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	stdin, _ := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "host:review-runtime",
		"status":     "success",
		"result":     "prefixed review dispatch",
	})
	runSubagentStop(t, stdin)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 1 {
		t.Fatalf("records: got %d, want 1", len(records))
	}
	if records[0].Phase != "review-runtime" || records[0].Agent != "review-runtime" {
		t.Errorf("row: got phase=%q agent=%q, want review-runtime/review-runtime", records[0].Phase, records[0].Agent)
	}
}

// TestSubagentStop_PersistPhaseCost_SkipsForeignReviewAgentsFailSafe mirrors
// the JS fail-safe case: foreign review-* names (including the legacy 4R
// `review-reliability`) must not write a row.
func TestSubagentStop_PersistPhaseCost_SkipsForeignReviewAgentsFailSafe(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	for _, agent := range []string{"review-invented", "review-reliability"} {
		stdin, _ := json.Marshal(map[string]any{
			"cwd":        workspace,
			"agent_type": agent,
			"status":     "success",
			"result":     "foreign dispatch must be ignored",
		})
		runSubagentStop(t, stdin)
	}

	costPath := filepath.Join(workspace, ".ospec", "session", "strict-result-envelope", "phase-costs.jsonl")
	if _, err := os.Stat(costPath); err == nil {
		t.Error("phase-costs.jsonl must NOT be created for foreign review agents")
	}
}

// TestSubagentStop_EstTokensMatchesJSFormula asserts the Go integer formula
// (len(str)+2)/4 equals the JS Math.round(byteLength/4) on a known
// non-ASCII payload, per the design's cross-runtime parity decision.
func TestSubagentStop_EstTokensMatchesJSFormula(t *testing.T) {
	// "café" is 5 UTF-8 bytes (é is 2 bytes) — Math.round(5/4) = round(1.25) = 1.
	got := hooks.EstimateResultTokens("café")
	want := 1
	if got != want {
		t.Errorf("EstimateResultTokens(%q): got %d, want %d (Go int formula must match JS Math.round(byteLength/4))", "café", got, want)
	}

	// "abcdefg" is 7 bytes — Math.round(7/4) = round(1.75) = 2.
	got2 := hooks.EstimateResultTokens("abcdefg")
	if got2 != 2 {
		t.Errorf("EstimateResultTokens(abcdefg): got %d, want 2", got2)
	}
}

// ── parity fixtures (E1) ──────────────────────────────────────────────────────

// TestSubagentStop_ParityFixtures loads the golden parity fixtures under
// internal/testdata/parity/subagent-stop-*.json and verifies that the Go
// handler produces byte-for-byte identical output to expectedStdout in each
// fixture, mirroring TestPreToolUse_ParityFixtures. The fixtures reference a
// placeholder cwd token (see internal/testdata/parity/README) that is
// substituted here with the checked-in, openspec-free fixture workspace so
// the run can never resolve to — and mutate — a real state.yaml.
func TestSubagentStop_ParityFixtures(t *testing.T) {
	pattern := filepath.Join("..", "testdata", "parity", "subagent-stop-*.json")
	paths, err := filepath.Glob(pattern)
	if err != nil {
		t.Fatalf("glob pattern error: %v", err)
	}
	if len(paths) < 4 {
		t.Fatalf("SubagentStop parity fixture set must not shrink below 4; found %d", len(paths))
	}

	workspaceAbs, err := filepath.Abs(filepath.Join("..", "testdata", "parity", "subagent-stop-workspace"))
	if err != nil {
		t.Fatalf("resolve fixture workspace: %v", err)
	}
	phaseCostWorkspaceAbs, err := filepath.Abs(filepath.Join("..", "testdata", "parity", "subagent-stop-phase-cost-workspace"))
	if err != nil {
		t.Fatalf("resolve phase-cost fixture workspace: %v", err)
	}
	ambiguousWorkspaceAbs, err := filepath.Abs(filepath.Join("..", "testdata", "parity", "subagent-stop-ambiguous-workspace"))
	if err != nil {
		t.Fatalf("resolve ambiguous fixture workspace: %v", err)
	}
	pluginRoot, err := filepath.Abs(filepath.Join("..", ".."))
	if err != nil {
		t.Fatalf("resolve plugin root: %v", err)
	}
	t.Setenv("OSPEC_PLUGIN_ROOT", pluginRoot)
	// JSON-escape backslashes (Windows paths) before splicing into the raw
	// stdin JSON text, mirroring parity-contract.test.js's prepareStdin.
	escapedWorkspace := strings.ReplaceAll(workspaceAbs, `\`, `\\`)
	escapedPhaseCostWorkspace := strings.ReplaceAll(phaseCostWorkspaceAbs, `\`, `\\`)
	escapedAmbiguousWorkspace := strings.ReplaceAll(ambiguousWorkspaceAbs, `\`, `\\`)

	type fixture struct {
		Description    string `json:"description"`
		Stdin          string `json:"stdin"`
		ExpectedStdout string `json:"expectedStdout"`
	}

	for _, p := range paths {
		name := filepath.Base(p)
		t.Run(name, func(t *testing.T) {
			data, err := os.ReadFile(p)
			if err != nil {
				t.Fatalf("read fixture %s: %v", p, err)
			}
			var fix fixture
			if err := json.Unmarshal(data, &fix); err != nil {
				t.Fatalf("parse fixture %s: %v", p, err)
			}

			costFile := filepath.Join(phaseCostWorkspaceAbs, ".ospec", "session", "demo", "phase-costs.jsonl")
			if strings.Contains(name, "phase-cost-active-change") {
				os.Remove(costFile)
				defer os.Remove(costFile)
			}
			ambiguousStatePaths := []string{
				filepath.Join(ambiguousWorkspaceAbs, "openspec", "changes", "first", "state.yaml"),
				filepath.Join(ambiguousWorkspaceAbs, "openspec", "changes", "second", "state.yaml"),
			}
			var ambiguousStatesBefore []string
			if strings.Contains(name, "ambiguous-active-change") {
				for _, statePath := range ambiguousStatePaths {
					state, err := os.ReadFile(statePath)
					if err != nil {
						t.Fatal(err)
					}
					ambiguousStatesBefore = append(ambiguousStatesBefore, string(state))
				}
			}

			stdin := strings.ReplaceAll(fix.Stdin, "__SUBAGENT_STOP_FIXTURE_WORKSPACE__", escapedWorkspace)
			stdin = strings.ReplaceAll(stdin, "__SUBAGENT_STOP_PHASE_COST_WORKSPACE__", escapedPhaseCostWorkspace)
			stdin = strings.ReplaceAll(stdin, "__SUBAGENT_STOP_AMBIGUOUS_WORKSPACE__", escapedAmbiguousWorkspace)
			stdout, _ := hooks.Dispatch([]string{"subagent-stop"}, []byte(stdin))

			// SubagentStop's documented fail-open fixture (missing/malformed
			// json:result-envelope fence) never surfaces implementation-specific
			// message text in stdout, so only the stable continue:true field is
			// asserted for it; everything else is byte-for-byte.
			if strings.Contains(name, "malformed-envelope") {
				var actual, expected map[string]any
				if err := json.Unmarshal(stdout, &actual); err != nil {
					t.Fatalf("parse actual stdout: %v; raw=%q", err, stdout)
				}
				if err := json.Unmarshal([]byte(fix.ExpectedStdout), &expected); err != nil {
					t.Fatalf("parse expected stdout: %v", err)
				}
				if actual["continue"] != true || expected["continue"] != true {
					t.Errorf("fail-open fixture %s: continue must be true on both sides; got=%v want=%v", name, actual, expected)
				}
				return
			}

			if string(stdout) != fix.ExpectedStdout {
				t.Errorf("parity mismatch for %s\n  got:  %q\n  want: %q", name, stdout, fix.ExpectedStdout)
			}

			if strings.Contains(name, "ambiguous-active-change") {
				if _, err := os.Stat(filepath.Join(ambiguousWorkspaceAbs, ".ospec", "session")); !os.IsNotExist(err) {
					t.Errorf("ambiguous fixture must not append phase costs, stat error=%v", err)
				}
				for i, statePath := range ambiguousStatePaths {
					after, err := os.ReadFile(statePath)
					if err != nil {
						t.Fatal(err)
					}
					if string(after) != ambiguousStatesBefore[i] {
						t.Errorf("ambiguous fixture must not project %s", statePath)
					}
				}
			}

			if strings.Contains(name, "phase-cost-active-change") {
				if _, err := os.Stat(costFile); os.IsNotExist(err) {
					t.Errorf("expected phase-costs.jsonl to be written for active change fixture")
				} else {
					content, _ := os.ReadFile(costFile)
					lines := strings.Split(strings.TrimSpace(string(content)), "\n")
					if len(lines) != 1 {
						t.Errorf("expected exactly 1 line, got %d", len(lines))
					} else {
						var record map[string]any
						if err := json.Unmarshal([]byte(lines[0]), &record); err != nil {
							t.Errorf("failed to unmarshal record: %v", err)
						} else {
							expected := map[string]any{
								"phase":                        "design",
								"agent":                        "sdd-design",
								"estimated_prompt_tokens":      float64(2),
								"estimated_artifact_tokens":    float64(2),
								"estimated_tool_output_tokens": float64(2),
								"estimated_output_tokens":      float64(3),
								"duration_ms":                  float64(18000),
								"model_tier":                   "premium",
								"status":                       "success",
								"relaunch":                     false,
							}
							for field, want := range expected {
								if got := record[field]; got != want {
									t.Errorf("%s: got %v, want %v", field, got, want)
								}
							}
							ts, ok := record["ts"].(string)
							if !ok {
								t.Errorf("ts: got %T, want string", record["ts"])
							} else if parsed, err := time.Parse(time.RFC3339Nano, ts); err != nil {
								t.Errorf("ts: got %q, want valid ISO 8601 UTC: %v", ts, err)
							} else if parsed.Location() != time.UTC || !strings.HasSuffix(ts, "Z") {
								t.Errorf("ts: got %q, want UTC timestamp ending in Z", ts)
							}
						}
					}
				}
			}
		})
	}
}

func TestSubagentStop_Triangulate(t *testing.T) {
	t.Run("error path continues with message", func(t *testing.T) {
		out, code := hooks.Dispatch([]string{"subagent-stop"}, []byte("{bad"))
		if code != 0 {
			t.Errorf("exitCode: got %d, want 0", code)
		}
		var r subagentStopResult
		if err := json.Unmarshal(out, &r); err != nil {
			t.Fatalf("parse: %v; raw=%q", err, out)
		}
		if !r.Continue {
			t.Errorf("continue: got false, want true")
		}
	})

	t.Run("agent_name fallback", func(t *testing.T) {
		ws := createSubagentWorkspace(t)
		stdin, _ := json.Marshal(map[string]any{
			"cwd":        ws,
			"agent_name": "my-agent",
			"result":     map[string]any{"skill_resolution": "fallback-path"},
		})
		runSubagentStop(t, stdin)
		events := readSubagentEvents(t, ws)
		if len(events) == 0 {
			t.Fatal("no events")
		}
		if events[0]["agent"] != "my-agent" {
			t.Errorf("agent: got %v, want my-agent", events[0]["agent"])
		}
	})

	t.Run("text resolution parsed from output field", func(t *testing.T) {
		ws := createSubagentWorkspace(t)
		stdin, _ := json.Marshal(map[string]any{
			"cwd":        ws,
			"agent_type": "sdd-spec",
			"output":     `status: blocked\nskill_resolution: none\n`,
		})
		r, _ := runSubagentStop(t, stdin)
		if !r.Continue {
			t.Errorf("continue: got false, want true")
		}
		// Should have recorded an event.
		events := readSubagentEvents(t, ws)
		if len(events) == 0 {
			t.Error("no events recorded for text resolution 'none'")
		}
	})
}

func TestSubagentStop_ReviewPhaseCostAllowlistAndRelaunch(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	agents := []string{"review-change", "review-trust", "review-runtime", "review-evolution", "review-efficiency", "review-correction"}
	for _, agent := range agents {
		stdin, _ := json.Marshal(map[string]any{
			"cwd": workspace, "agent_type": agent, "status": "success",
			"telemetry": map[string]any{"prompt": "café", "artifact": "文", "tool_output": "abc", "output": "z"},
		})
		runSubagentStop(t, stdin)
	}
	ignored, _ := json.Marshal(map[string]any{"cwd": workspace, "agent_type": "review-invented", "status": "success"})
	runSubagentStop(t, ignored)
	retry, _ := json.Marshal(map[string]any{"cwd": workspace, "agent_type": "review-correction", "status": "success", "telemetry": map[string]any{"prompt": "café"}})
	runSubagentStop(t, retry)

	records := readPhaseCosts(t, workspace, "strict-result-envelope")
	if len(records) != 7 {
		t.Fatalf("record count: got %d, want 7 (invented review agent must be ignored)", len(records))
	}
	for i, agent := range agents {
		got := records[i]
		if got.Phase != agent || got.Agent != agent {
			t.Errorf("record %d: got phase/agent %q/%q, want %q/%q", i, got.Phase, got.Agent, agent, agent)
		}
		if got.EstimatedPromptTokens != 2 || got.EstimatedArtifactTokens != 1 || got.EstimatedToolOutputTokens != 1 || got.EstimatedOutputTokens != 1 || got.DurationMs != 0 {
			t.Errorf("record %d UTF-8/default fallbacks: %+v", i, got)
		}
	}
	if records[6].Phase != "review-correction" {
		t.Errorf("retry phase: got %q", records[6].Phase)
	}
	if records[6].EstimatedArtifactTokens != 0 || records[6].EstimatedToolOutputTokens != 0 || records[6].EstimatedOutputTokens != 0 || records[6].DurationMs != 0 {
		t.Errorf("missing optional fields must be zero: %+v", records[6])
	}
	data, err := os.ReadFile(filepath.Join(workspace, ".ospec", "session", "strict-result-envelope", "phase-costs.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	var rows []map[string]any
	for _, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
		row := map[string]any{}
		if err := json.Unmarshal([]byte(line), &row); err != nil {
			t.Fatal(err)
		}
		rows = append(rows, row)
	}
	if rows[6]["relaunch"] != true {
		t.Errorf("same successful phase retry must relaunch: %#v", rows[6])
	}
}

func TestSubagentStop_NormalizeDispatchCostContext(t *testing.T) {
	// 1. Alias precedence for integers
	input1 := map[string]any{
		"telemetry": map[string]any{
			"estimated_prompt_tokens":      float64(10),
			"estimated_artifact_tokens":    float64(20),
			"estimated_tool_output_tokens": float64(30),
			"estimated_output_tokens":      float64(40),
			"duration_ms":                  float64(1000),
		},
		"estimated_prompt_tokens": float64(100),
	}
	ctx1 := hooks.NormalizeDispatchCostContext(input1)
	if ctx1["prompt"] != 10 || ctx1["artifact"] != 20 || ctx1["tool_output"] != 30 || ctx1["output"] != 40 || ctx1["duration_ms"] != 1000 {
		t.Errorf("ctx1 wrong: %+v", ctx1)
	}

	// 2. Fallbacks for integers and alias precedence
	input2 := map[string]any{
		"estimated_prompt_tokens": float64(100),
		"usage": map[string]any{
			"prompt_tokens":      float64(1000),
			"artifact_tokens":    float64(200),
			"tool_output_tokens": float64(300),
			"output_tokens":      float64(400),
		},
		"duration_ms": float64(2000),
	}
	ctx2 := hooks.NormalizeDispatchCostContext(input2)
	if ctx2["prompt"] != 100 || ctx2["artifact"] != 200 || ctx2["tool_output"] != 300 || ctx2["output"] != 400 || ctx2["duration_ms"] != 2000 {
		t.Errorf("ctx2 wrong: %+v", ctx2)
	}

	// 3. UTF-8 segment heuristics
	input3 := map[string]any{
		"telemetry": map[string]any{
			"prompt":      "café",
			"artifact":    "abcd",
			"tool_output": "",
			"output":      "a",
		},
	}
	ctx3 := hooks.NormalizeDispatchCostContext(input3)
	if ctx3["prompt"] != 2 || ctx3["artifact"] != 1 || ctx3["tool_output"] != 0 || ctx3["output"] != 1 {
		t.Errorf("ctx3 wrong: %+v", ctx3)
	}

	// 4. Invalid segments produce 0
	input4 := map[string]any{
		"prompt": float64(12345),
		"telemetry": map[string]any{
			"artifact": map[string]any{"some": "object"},
		},
	}
	ctx4 := hooks.NormalizeDispatchCostContext(input4)
	if ctx4["prompt"] != 0 || ctx4["artifact"] != 0 {
		t.Errorf("ctx4 wrong: %+v", ctx4)
	}
}

func TestSubagentStop_PersistPhaseCost_O1(t *testing.T) {
	ws := createSubagentWorkspace(t)

	// Write models.yaml to workspace (plugin root)
	modelsContent := `
agents:
  sdd-design: premium
  sdd-apply: default
  _default: default
tiers:
  premium:
    claude: opus
  default:
    claude: sonnet
`
	if err := os.WriteFile(filepath.Join(ws, "models.yaml"), []byte(modelsContent), 0644); err != nil {
		t.Fatalf("write models.yaml: %v", err)
	}

	// Create active change state
	changeDir := filepath.Join(ws, "openspec", "changes", "test-change")
	if err := os.MkdirAll(changeDir, 0755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	stateYAML := "change:\n  status: active\n"
	if err := os.WriteFile(filepath.Join(changeDir, "state.yaml"), []byte(stateYAML), 0644); err != nil {
		t.Fatalf("write state.yaml: %v", err)
	}

	// Set OSPEC_PLUGIN_ROOT env var so Go reader resolves the correct models.yaml
	t.Setenv("OSPEC_PLUGIN_ROOT", ws)

	stdinInput := map[string]any{
		"cwd":                     ws,
		"agent_type":              "sdd-design",
		"status":                  "success",
		"estimated_prompt_tokens": float64(12),
		"telemetry": map[string]any{
			"estimated_artifact_tokens":    float64(34),
			"estimated_tool_output_tokens": float64(56),
			"output":                       "hello world",
		},
		"duration_ms": float64(500),
	}

	stdin, _ := json.Marshal(stdinInput)
	_, exitCode := runSubagentStop(t, stdin)
	if exitCode != 0 {
		t.Fatalf("runSubagentStop exit code: got %d, want 0", exitCode)
	}

	// Read recorded phase cost
	costFile := filepath.Join(ws, ".ospec", "session", "test-change", "phase-costs.jsonl")
	data, err := os.ReadFile(costFile)
	if err != nil {
		t.Fatalf("read phase-costs.jsonl: %v", err)
	}

	var record map[string]any
	if err := json.Unmarshal(data, &record); err != nil {
		t.Fatalf("unmarshal record: %v", err)
	}

	if record["phase"] != "design" {
		t.Errorf("phase: got %v, want design", record["phase"])
	}
	if record["agent"] != "sdd-design" {
		t.Errorf("agent: got %v, want sdd-design", record["agent"])
	}
	if record["estimated_prompt_tokens"] != float64(12) {
		t.Errorf("estimated_prompt_tokens: got %v, want 12", record["estimated_prompt_tokens"])
	}
	if record["estimated_artifact_tokens"] != float64(34) {
		t.Errorf("estimated_artifact_tokens: got %v, want 34", record["estimated_artifact_tokens"])
	}
	if record["estimated_tool_output_tokens"] != float64(56) {
		t.Errorf("estimated_tool_output_tokens: got %v, want 56", record["estimated_tool_output_tokens"])
	}
	if record["estimated_output_tokens"] != float64(3) { // "hello world" -> 11 bytes -> ceil(11/4) = 3
		t.Errorf("estimated_output_tokens: got %v, want 3", record["estimated_output_tokens"])
	}
	if record["duration_ms"] != float64(500) {
		t.Errorf("duration_ms: got %v, want 500", record["duration_ms"])
	}
	if record["model_tier"] != "premium" {
		t.Errorf("model_tier: got %v, want premium", record["model_tier"])
	}
	if record["status"] != "success" {
		t.Errorf("status: got %v, want success", record["status"])
	}
	if record["relaunch"] != false {
		t.Errorf("relaunch: got %v, want false", record["relaunch"])
	}
	if _, ok := record["ts"].(string); !ok {
		t.Errorf("ts is missing or not a string")
	}
}

func TestResolveDispatchStatus_PrefixedSpec(t *testing.T) {
	// plugin-host:sdd-spec con envelope inválido (sin ambiguity signals) -> fail-closed a "blocked"
	invalidInput := map[string]any{
		"agent_type": "plugin-host:sdd-spec",
		"status":     "success",
		"result":     buildFenceText(validSubagentEnvelope()),
	}
	if got := hooks.ResolveDispatchStatusForTest(invalidInput); got != "blocked" {
		t.Errorf("prefixed sdd-spec with invalid envelope must resolve to 'blocked', got %q", got)
	}

	// plugin-host:sdd-spec con envelope válido (con ambiguity signals) -> "success"
	validInput := map[string]any{
		"agent_type": "plugin-host:sdd-spec",
		"status":     "blocked",
		"result":     buildFenceText(validSpecSubagentEnvelope()),
	}
	if got := hooks.ResolveDispatchStatusForTest(validInput); got != "success" {
		t.Errorf("prefixed sdd-spec with valid envelope must resolve to 'success', got %q", got)
	}
}

func TestPersistResultEnvelope_PrefixedAndForeignAgent(t *testing.T) {
	// Dispatch prefijado válido (plugin-host:sdd-design) actualiza state.yaml
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	hooks.PersistResultEnvelopeForTest(map[string]any{
		"cwd":        workspace,
		"agent_type": "plugin-host:sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	}, workspace)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `summary: "Diseñó el flujo de persistencia del envelope."`) {
		t.Errorf("expected summary to be persisted for prefixed dispatch, got:\n%s", updated)
	}
	if !strings.Contains(string(updated), `- "Fill-gap merge sobre last-writer-wins"`) {
		t.Errorf("expected key_decisions to be persisted for prefixed dispatch, got:\n%s", updated)
	}

	// Agente no reconocido o foráneo (host:unsupported-worker) omite persistencia fail-safely
	foreignWorkspace, foreignStatePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	hooks.PersistResultEnvelopeForTest(map[string]any{
		"cwd":        foreignWorkspace,
		"agent_type": "host:unsupported-worker",
		"result":     buildFenceText(validSubagentEnvelope()),
	}, foreignWorkspace)

	after, err := os.ReadFile(foreignStatePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Errorf("state.yaml must be byte-for-byte untouched for foreign agent, got:\n%s", after)
	}
}

func TestPersistResultEnvelope_LegacyProseAdapted(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	legacyProse := "Work completed.\n**Status**: success\n**Summary**: Diseñó el flujo adaptado en Go.\n**Artifacts**: `openspec/changes/strict-result-envelope/design.md`\n**Next**: sdd-tasks\n**Risks**: None\n**Skill Resolution**: injected"

	hooks.PersistResultEnvelopeForTest(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     legacyProse,
	}, workspace)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `summary: "Diseñó el flujo adaptado en Go."`) {
		t.Errorf("expected legacy prose summary to be persisted, got:\n%s", updated)
	}
}

func TestPersistResultEnvelope_LegacyTranscriptAdapted(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	transcriptPath := filepath.Join(workspace, "transcript.jsonl")
	legacyProse := "Work completed from transcript.\n**Status**: success\n**Summary**: Diseñó el flujo desde transcripción Go.\n**Artifacts**: inline\n**Next**: sdd-tasks\n**Risks**: None\n**Skill Resolution**: injected"

	lineData, _ := json.Marshal(map[string]any{"role": "assistant", "content": legacyProse})
	if err := os.WriteFile(transcriptPath, append(lineData, '\n'), 0644); err != nil {
		t.Fatal(err)
	}

	hooks.PersistResultEnvelopeForTest(map[string]any{
		"cwd":             workspace,
		"agent_type":      "sdd-design",
		"transcript_path": transcriptPath,
	}, workspace)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `summary: "Diseñó el flujo desde transcripción Go."`) {
		t.Errorf("expected transcript summary to be persisted, got:\n%s", updated)
	}
}

func TestPersistResultEnvelope_LegacySpecFailClosed(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptySpecSummary)

	legacySpecProse := "Spec work completed.\n**Status**: success\n**Summary**: Spec legacy sin ambiguity signals.\n**Artifacts**: inline\n**Next**: sdd-design\n**Risks**: None\n**Skill Resolution**: injected"

	hooks.PersistResultEnvelopeForTest(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-spec",
		"result":     legacySpecProse,
	}, workspace)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(updated) != stateWithEmptySpecSummary {
		t.Errorf("state.yaml must be untouched when sdd-spec fails closed, got:\n%s", updated)
	}
}

func TestResolveDispatchStatus_LegacyRawTextAndTranscript(t *testing.T) {
	legacyProse := "**Status**: success\n**Summary**: Resuelto legacy Go."

	gotRaw := hooks.ResolveDispatchStatusForTest(map[string]any{
		"agent_type": "sdd-design",
		"result":     legacyProse,
	})
	if gotRaw != "success" {
		t.Errorf("expected status 'success' from legacy raw text, got %q", gotRaw)
	}

	workspace := t.TempDir()
	transcriptPath := filepath.Join(workspace, "transcript.jsonl")
	lineData, _ := json.Marshal(map[string]any{"role": "assistant", "content": legacyProse})
	if err := os.WriteFile(transcriptPath, append(lineData, '\n'), 0644); err != nil {
		t.Fatal(err)
	}

	gotTranscript := hooks.ResolveDispatchStatusForTest(map[string]any{
		"agent_type":      "sdd-design",
		"transcript_path": transcriptPath,
	})
	if gotTranscript != "success" {
		t.Errorf("expected status 'success' from legacy transcript, got %q", gotTranscript)
	}
}

func TestResolveDispatchStatus_LegacySpecFailClosed(t *testing.T) {
	legacySpecProse := "**Status**: success\n**Summary**: Spec legacy sin ambiguity signals."

	got := hooks.ResolveDispatchStatusForTest(map[string]any{
		"agent_type": "sdd-spec",
		"status":     "success",
		"result":     legacySpecProse,
	})
	if got != "blocked" {
		t.Errorf("expected status 'blocked' for legacy spec without ambiguity signals, got %q", got)
	}
}

func TestSubagentStop_RecoversOrphanBackupBeforeActiveChangeDiscovery(t *testing.T) {
	workspace := t.TempDir()
	changeDir := filepath.Join(workspace, "openspec", "changes", "strict-result-envelope")
	if err := os.MkdirAll(changeDir, 0755); err != nil {
		t.Fatal(err)
	}
	statePath := filepath.Join(changeDir, "state.yaml")
	backupPath := statePath + ".bak"
	if err := os.WriteFile(backupPath, []byte(stateWithEmptyDesignSummary), 0644); err != nil {
		t.Fatal(err)
	}
	stdin, err := json.Marshal(map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     buildFenceText(validSubagentEnvelope()),
	})
	if err != nil {
		t.Fatal(err)
	}
	result, code := runSubagentStop(t, stdin)
	if code != 0 || !result.Continue {
		t.Fatalf("hook must preserve its continuation protocol: code=%d result=%+v", code, result)
	}
	state, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatalf("hook must restore state.yaml before active-change discovery: %v", err)
	}
	if !strings.Contains(string(state), `summary: "Diseñó el flujo de persistencia del envelope."`) {
		t.Fatalf("recovered active state was not projected:\n%s", state)
	}
	if _, err := os.Stat(backupPath); !os.IsNotExist(err) {
		t.Fatalf("orphan backup must be consumed, stat error=%v", err)
	}
}

func TestSubagentStop_Integration_LegacyDispatchAndProjection(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)

	legacyProse := "Design work completed.\n**Status**: success\n**Summary**: Integración completa legacy en Go.\n**Artifacts**: `openspec/changes/strict-result-envelope/design.md`\n**Next**: sdd-tasks\n**Risks**: None\n**Skill Resolution**: injected"

	input := map[string]any{
		"cwd":        workspace,
		"agent_type": "sdd-design",
		"result":     legacyProse,
	}

	status := hooks.ResolveDispatchStatusForTest(input)
	if status != "success" {
		t.Errorf("expected dispatch status 'success', got %q", status)
	}

	hooks.PersistResultEnvelopeForTest(input, workspace)

	updated, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updated), `summary: "Integración completa legacy en Go."`) {
		t.Errorf("expected state.yaml summary to be persisted, got:\n%s", updated)
	}
}

// ── REQ-hooks-033: the subagent's own output ─────────────────────────────────
// In Claude Code transcript_path is the main session's transcript, whose last
// envelope belongs to the subagent that ran before, and the hook fires before
// the subagent's own transcript holds its final message.

func proposalEnvelope() map[string]any {
	envelope := validSubagentEnvelope()
	envelope["executive_summary"] = "Propuso el alcance del cambio anterior."
	envelope["next_recommended"] = "sdd-spec"
	return envelope
}

func writeAssistantTranscript(t *testing.T, path, text string) {
	t.Helper()
	line, _ := json.Marshal(map[string]any{
		"type":    "assistant",
		"message": map[string]any{"role": "assistant", "content": []any{map[string]any{"type": "text", "text": text}}},
	})
	if err := os.WriteFile(path, append(line, '\n'), 0644); err != nil {
		t.Fatal(err)
	}
}

func TestSubagentStop_EnvelopeComesFromTheSubagentsOwnOutput(t *testing.T) {
	cases := []struct {
		name  string
		input func(main, agent string) map[string]any
	}{
		{"last_assistant_message over both transcripts", func(main, agent string) map[string]any {
			return map[string]any{"transcript_path": main, "agent_transcript_path": agent + ".missing", "last_assistant_message": buildFenceText(validSubagentEnvelope())}
		}},
		{"agent transcript over the main session's", func(main, agent string) map[string]any {
			return map[string]any{"transcript_path": main, "agent_transcript_path": agent}
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
			mainPath := filepath.Join(workspace, "main.jsonl")
			agentPath := filepath.Join(workspace, "agent.jsonl")
			writeAssistantTranscript(t, mainPath, buildFenceText(proposalEnvelope()))
			writeAssistantTranscript(t, agentPath, buildFenceText(validSubagentEnvelope()))
			input := tc.input(mainPath, agentPath)
			input["cwd"] = workspace
			input["agent_type"] = "sdd-design"
			stdin, _ := json.Marshal(input)

			runSubagentStop(t, stdin)

			after, err := os.ReadFile(statePath)
			if err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(string(after), `summary: "Diseñó el flujo de persistencia del envelope."`) || strings.Contains(string(after), "Propuso el alcance") {
				t.Fatalf("the envelope must come from the subagent's own output:\n%s", after)
			}
		})
	}
}

func TestSubagentStop_LastAssistantMessageWithoutEnvelopeProjectsNothing(t *testing.T) {
	workspace, statePath := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	agentPath := filepath.Join(workspace, "agent.jsonl")
	writeAssistantTranscript(t, agentPath, buildFenceText(validSubagentEnvelope()))
	stdin, _ := json.Marshal(map[string]any{
		"cwd": workspace, "agent_type": "sdd-design", "agent_transcript_path": agentPath,
		"last_assistant_message": "I could not finish the design.",
	})

	runSubagentStop(t, stdin)

	after, err := os.ReadFile(statePath)
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != stateWithEmptyDesignSummary {
		t.Fatalf("a final message without an envelope must project nothing:\n%s", after)
	}
	if records := readPhaseCosts(t, workspace, "strict-result-envelope"); records[0].Status != "unknown" {
		t.Fatalf("dispatch status must not come from the transcript: %q", records[0].Status)
	}
}

func TestSubagentStop_SkillResolutionComesFromTheSubagentsOwnOutput(t *testing.T) {
	ws := createSubagentWorkspace(t)
	mainPath := filepath.Join(ws, "main.jsonl")
	agentPath := filepath.Join(ws, "agent.jsonl")
	if err := os.WriteFile(mainPath, []byte(`{"role":"assistant","result":{"status":"success","skill_resolution":"fallback-registry"}}`+"\n"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(agentPath, []byte(`{"role":"assistant","result":{"status":"success","skill_resolution":"injected"}}`+"\n"), 0644); err != nil {
		t.Fatal(err)
	}
	healthy := validSubagentEnvelope()
	healthy["skill_resolution"] = "injected"
	for _, input := range []map[string]any{
		{"transcript_path": mainPath, "agent_transcript_path": agentPath},
		{"agent_transcript_path": mainPath, "last_assistant_message": buildFenceText(healthy)},
	} {
		input["cwd"] = ws
		input["agent_type"] = "sdd-verify"
		stdin, _ := json.Marshal(input)
		r, _ := runSubagentStop(t, stdin)
		if r.SystemMessage != "" {
			t.Fatalf("a healthy subagent must not be reported degraded from another transcript: %+v (input %v)", r, input)
		}
	}
	if _, err := os.Stat(filepath.Join(ws, filepath.FromSlash(store.RuntimeEventsRelPath))); !os.IsNotExist(err) {
		t.Fatalf("no degraded event may be recorded, stat error=%v", err)
	}
}

func TestSubagentStop_HostBindingHashesTheSubagentsOwnTranscript(t *testing.T) {
	workspace, _ := createChangeWorkspace(t, stateWithEmptyDesignSummary)
	mainPath := filepath.Join(workspace, "main.jsonl")
	agentPath := filepath.Join(workspace, "agent.jsonl")
	if err := os.WriteFile(mainPath, []byte("main session bytes\n"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(agentPath, []byte("subagent bytes\n"), 0644); err != nil {
		t.Fatal(err)
	}
	stdin, _ := json.Marshal(map[string]any{
		"cwd": workspace, "agent_type": "sdd-apply", "status": "success", "session_id": "session-a",
		"transcript_path": mainPath, "agent_transcript_path": agentPath,
	})
	runSubagentStop(t, stdin)

	record := readPhaseCosts(t, workspace, "strict-result-envelope")[0]
	want := fmt.Sprintf("%x", sha256.Sum256([]byte("subagent bytes\n")))
	if record.HostBinding["transcript_sha256"] != want {
		t.Fatalf("binding must hash the subagent's transcript: %#v", record.HostBinding)
	}
}
