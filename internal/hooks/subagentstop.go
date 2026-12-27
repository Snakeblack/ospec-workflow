// subagent-stop hook handler.
// Ports runSubagentStop from scripts/hooks/subagent-stop.js.
// Always exits 0 and emits {"continue":true}. Uses internal/store for advisory-locked append.
package hooks

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/snakeblack/ospec-workflow/internal/agentidentity"
	"github.com/snakeblack/ospec-workflow/internal/modelconfig"
	"github.com/snakeblack/ospec-workflow/internal/resultenvelope"
	"github.com/snakeblack/ospec-workflow/internal/store"
)

func init() {
	Register(&subagentStopHandler{})
}

type subagentStopHandler struct{}

func (h *subagentStopHandler) Name() string { return "subagent-stop" }

// resultFields mirrors RESULT_FIELDS in subagent-stop.js.
var resultFields = []string{
	"result",
	"output",
	"response",
	"final_output",
	"final_result",
	"message",
	"content",
}

// NormalizeResolution lowercases and trims a resolution value.
func NormalizeResolution(value any) string {
	if value == nil {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(fmt.Sprintf("%v", value)))
}

// IsDegradedResolution reports whether resolution is one of the three degraded values.
// Exported for testing.
func IsDegradedResolution(resolution string) bool {
	switch resolution {
	case "fallback-registry", "fallback-path", "none":
		return true
	}
	return false
}

// FindStructuredResolution searches v recursively for a skill_resolution field.
// JSON payloads are always acyclic, so no cycle-detection is needed.
// Exported for testing.
func FindStructuredResolution(v any) string {
	if v == nil {
		return ""
	}
	switch val := v.(type) {
	case map[string]any:
		if res, ok := val["skill_resolution"]; ok {
			if s := NormalizeResolution(res); s != "" {
				return s
			}
		}
		// Iterate child values in a deterministic order. Go randomizes map
		// iteration, so we sort keys and walk them in reverse to keep a stable
		// "last sibling wins" result regardless of run-to-run map ordering.
		keys := make([]string, 0, len(val))
		for k := range val {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for i := len(keys) - 1; i >= 0; i-- {
			if res := FindStructuredResolution(val[keys[i]]); res != "" {
				return res
			}
		}
	case []any:
		for i := len(val) - 1; i >= 0; i-- {
			if res := FindStructuredResolution(val[i]); res != "" {
				return res
			}
		}
	}
	return ""
}

// parseJsonText attempts to JSON-decode a string, returning nil on failure.
func parseJsonText(text string) any {
	text = strings.TrimSpace(text)
	if text == "" {
		return nil
	}
	var v any
	if err := json.Unmarshal([]byte(text), &v); err != nil {
		return nil
	}
	return v
}

// Los espacios de \s de JavaScript incluyen el BOM y los separadores Unicode.
const resolutionSpace = `[\s\v\p{Z}\x{FEFF}]*`
const resolutionQuote = "[\"'`]?"

var textResolution = regexp.MustCompile(`((?i:skill_resolution))` + resolutionQuote +
	resolutionSpace + `[:=]` + resolutionSpace + resolutionQuote + `([a-zA-Z-]+)`)

// findTextResolution extracts a skill_resolution value from free text.
// Ports findTextResolution from subagent-stop.js.
func findTextResolution(text string) string {
	parsed := parseJsonText(text)
	if parsed != nil {
		if res := FindStructuredResolution(parsed); res != "" {
			return res
		}
	}
	// Los índices pertenecen al original. Pasar a minúsculas puede cambiar su longitud.
	last := ""
	for {
		match := textResolution.FindStringSubmatchIndex(text)
		if match == nil {
			return strings.ToLower(last)
		}
		// El patrón /i de Node sin /u no acepta ſ ni K en la clave.
		if match[3]-match[2] == len("skill_resolution") {
			last = text[match[4]:match[5]]
		}
		text = text[match[1]:]
	}
}

// findResolutionInValue dispatches between string and object values.
func findResolutionInValue(v any) string {
	switch val := v.(type) {
	case string:
		return findTextResolution(val)
	default:
		return FindStructuredResolution(v)
	}
}

// findResolutionInInput extracts the resolution from the top-level input object.
// Ports findResolutionInInput from subagent-stop.js.
func findResolutionInInput(input map[string]any) string {
	if direct, ok := input["skill_resolution"]; ok {
		if s := NormalizeResolution(direct); s != "" {
			return s
		}
	}
	for _, field := range resultFields {
		v, ok := input[field]
		if !ok {
			continue
		}
		if res := findResolutionInValue(v); res != "" {
			return res
		}
	}
	return ""
}

// findResolutionInJsonLines scans JSONL content for a resolution, last match wins.
func findResolutionInJsonLines(content string) string {
	lines := strings.Split(content, "\n")
	// Scan in reverse.
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if line == "" {
			continue
		}
		parsed := parseJsonText(line)
		if parsed == nil {
			continue
		}
		m, ok := parsed.(map[string]any)
		if !ok {
			continue
		}
		if res := FindStructuredResolution(m); res != "" {
			return res
		}
		for _, field := range resultFields {
			v, ok := m[field]
			if !ok {
				continue
			}
			if res := findResolutionInValue(v); res != "" {
				return res
			}
		}
	}
	return ""
}

// findResolutionInTranscript reads a transcript file and extracts the resolution.
// The path must be absolute and contain no ".." segment; any rejected path is
// treated as absent (identical degradation to ENOENT) — no os.ReadFile call is made.
func findResolutionInTranscript(transcriptPath string) (string, error) {
	path, ok := validatePath(transcriptPath)
	if !ok {
		return "", nil // treated as absent — no readFilePermissive call
	}
	data, err := readFilePermissive(path)
	if err != nil {
		return "", err
	}
	if data == nil {
		return "", nil
	}
	content := string(data)
	if parsed := parseJsonText(content); parsed != nil {
		if res := FindStructuredResolution(parsed); res != "" {
			return res, nil
		}
	}
	return findResolutionInJsonLines(content), nil
}

// readFilePermissive reads a file, returning nil content (no error) for ENOENT/EACCES.
func readFilePermissive(path string) ([]byte, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) || os.IsPermission(err) {
			return nil, nil
		}
		return nil, err
	}
	return data, nil
}

// resolveTranscriptPath resolves the dispatch's transcript for every reader
// (REQ-hooks-006/033). The subagent's own transcript (agent_transcript_path,
// the only one Codex names) wins: in Claude Code transcript_path is the main
// session's, whose last envelope belongs to the subagent that ran before.
// transcript_path counts only when the host passes no agent transcript.
// Mirrors resolveTranscriptPath from scripts/hooks/subagent-stop.js.
func resolveTranscriptPath(input map[string]any) (string, bool) {
	if tp, ok := input["agent_transcript_path"].(string); ok && tp != "" {
		return tp, true
	}
	if tp, ok := input["transcript_path"].(string); ok && tp != "" {
		return tp, true
	}
	return "", false
}

// finalMessageOf returns last_assistant_message when the host passes it as a
// string (REQ-hooks-033): Claude Code fires SubagentStop before the
// subagent's transcript holds its final message, so that message is then the
// only source of the envelope and of skill_resolution, as for the review
// receipts (REQ-hooks-027).
func finalMessageOf(input map[string]any) (string, bool) {
	message, ok := input["last_assistant_message"].(string)
	return message, ok
}

// envelopeFromMessage mirrors envelopeFromMessage from
// scripts/lib/result-envelope.js: the message's json:result-envelope fence
// (an unversioned one adapted when the adapter accepts it), else the legacy
// prose adapted.
func envelopeFromMessage(text string) (map[string]any, bool) {
	if strings.TrimSpace(text) == "" {
		return nil, false
	}
	if envelope, found := resultenvelope.Extract(text); found && envelope != nil {
		if _, hasVersion := envelope["schema_version"]; !hasVersion {
			if adapted, ok, _ := resultenvelope.AdaptLegacyEnvelope(envelope); ok && adapted != nil {
				return adapted, true
			}
		}
		return envelope, true
	}
	if adapted, ok, _ := resultenvelope.AdaptLegacyEnvelope(text); ok && adapted != nil {
		return adapted, true
	}
	return nil, false
}

// resolveHostBinding mirrors the Node fallback without claiming a stronger
// provenance root than the hook payload exposes. The native host can bind a
// row to session/thread plus exact agent-transcript bytes; callers that require
// root codex-events bytes must continue to reject transcript_source below.
func canonicalO1Payload(record map[string]any) []byte {
	payload, _ := json.Marshal([]any{
		record["phase"], record["agent"], record["estimated_prompt_tokens"],
		record["estimated_artifact_tokens"], record["estimated_tool_output_tokens"],
		record["estimated_output_tokens"], record["duration_ms"], record["model_tier"],
		record["status"], record["ts"],
	})
	return payload
}

func readStableRootTranscript(filePath string) ([]byte, error) {
	parentInfo, err := os.Lstat(filepath.Dir(filePath))
	if err != nil || parentInfo.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("root transcript parent is unavailable or a symlink/reparse point")
	}
	before, err := os.Lstat(filePath)
	if err != nil || before.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("root transcript is unavailable or a symlink/reparse point")
	}
	file, err := os.Open(filePath)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	opened, err := file.Stat()
	if err != nil || !os.SameFile(before, opened) {
		return nil, fmt.Errorf("root transcript identity changed before read")
	}
	data, err := io.ReadAll(file)
	if err != nil {
		return nil, err
	}
	afterHandle, err := file.Stat()
	if err != nil {
		return nil, err
	}
	afterPath, err := os.Lstat(filePath)
	if err != nil || afterPath.Mode()&os.ModeSymlink != 0 || !os.SameFile(opened, afterHandle) || !os.SameFile(afterHandle, afterPath) || afterHandle.Size() != int64(len(data)) {
		return nil, fmt.Errorf("root transcript identity changed during read")
	}
	return data, nil
}

func resolveHostBinding(input map[string]any, workspace string, canonicalRecord map[string]any) map[string]any {
	binding := map[string]any{}
	for _, key := range []string{"session_id", "thread_id"} {
		if value, ok := input[key].(string); ok && strings.TrimSpace(value) != "" {
			binding["session_id"] = strings.TrimSpace(value)
			break
		}
	}
	for _, key := range []string{"event_id", "hook_event_id"} {
		if value, ok := input[key].(string); ok && strings.TrimSpace(value) != "" {
			binding["event_id"] = strings.TrimSpace(value)
			break
		}
	}

	if rootTranscriptPath := os.Getenv("OSPEC_CODEX_EVENTS_PATH"); rootTranscriptPath != "" {
		hostRunID := os.Getenv("OSPEC_BENCHMARK_RUN_ID")
		expectedPath := filepath.Clean(filepath.Join(workspace, ".eval-capture", "codex-events.jsonl"))
		cleaned, ok := validatePath(rootTranscriptPath)
		if !ok || filepath.Clean(cleaned) != expectedPath || hostRunID == "" {
			binding["status"] = "unsupported-host-binding"
			return binding
		}
		data, err := readStableRootTranscript(cleaned)
		if err != nil {
			binding["status"] = "unsupported-host-binding"
			return binding
		}
		newlineIndex := bytes.LastIndexByte(data, '\n')
		if newlineIndex < 0 {
			binding["status"] = "unsupported-host-binding"
			return binding
		}
		prefix := data[:newlineIndex+1]
		rootSessionIDs := []string{}
		events := []map[string]any{}
		for _, line := range bytes.Split(prefix, []byte{'\n'}) {
			line = bytes.TrimSuffix(line, []byte{'\r'})
			if len(line) == 0 {
				continue
			}
			var event map[string]any
			if err := json.Unmarshal(line, &event); err != nil {
				binding["status"] = "unsupported-host-binding"
				return binding
			}
			events = append(events, event)
			if event["type"] == "thread.started" {
				if threadID, ok := event["thread_id"].(string); ok && strings.TrimSpace(threadID) != "" {
					rootSessionIDs = append(rootSessionIDs, strings.TrimSpace(threadID))
				}
			}
		}
		if len(rootSessionIDs) != 1 {
			binding["status"] = "unsupported-host-binding"
			return binding
		}
		rootSessionID := rootSessionIDs[0]
		for _, event := range events {
			for _, key := range []string{"thread_id", "session_id"} {
				if value, ok := event[key].(string); ok && strings.TrimSpace(value) != "" && strings.TrimSpace(value) != rootSessionID {
					binding["status"] = "unsupported-host-binding"
					return binding
				}
			}
		}
		if sessionID, ok := binding["session_id"].(string); ok && sessionID != rootSessionID {
			binding["status"] = "unsupported-host-binding"
			return binding
		}
		sum := sha256.Sum256(prefix)
		prefixHash := fmt.Sprintf("%x", sum)
		return map[string]any{
			"status":                   "supported-observable-binding",
			"authentication":           "none",
			"session_id":               rootSessionID,
			"transcript_source":        "codex-events",
			"binding_scope":            "prefix",
			"transcript_prefix_bytes":  len(prefix),
			"transcript_prefix_sha256": prefixHash,
			"host_run_id":              hostRunID,
		}
	}

	transcriptPath, hasTranscript := resolveTranscriptPath(input)
	if _, hasSession := binding["session_id"]; !hasSession || !hasTranscript {
		binding["status"] = "unsupported-host-binding"
		return binding
	}
	cleaned, ok := validatePath(transcriptPath)
	if !ok {
		binding["status"] = "unsupported-host-binding"
		return binding
	}
	bytes, err := os.ReadFile(cleaned)
	if err != nil {
		binding["status"] = "unsupported-host-binding"
		return binding
	}
	sum := sha256.Sum256(bytes)
	binding["transcript_sha256"] = fmt.Sprintf("%x", sum)
	binding["transcript_source"] = "agent-transcript"
	return binding
}

// ── Result Envelope extraction/validation/persistence (C5) ──────────────────
// Ports findEnvelopeInInput/findEnvelopeInTranscript/persistResultEnvelope from
// scripts/hooks/subagent-stop.js. Mirrors the same §5.2 field-search order
// already used for skill_resolution (the final message alone when the host
// passes it, else resultFields, then the resolveTranscriptPath fallback), but
// looks for the strict json:result-envelope fence instead.

// findEnvelopeInValue searches v (string or nested structure) for the strict
// json:result-envelope fence. JSON payloads are always acyclic.
func findEnvelopeInValue(v any) (map[string]any, bool) {
	switch val := v.(type) {
	case string:
		return resultenvelope.Extract(val)
	case map[string]any:
		keys := make([]string, 0, len(val))
		for k := range val {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for i := len(keys) - 1; i >= 0; i-- {
			if value, found := findEnvelopeInValue(val[keys[i]]); found {
				return value, found
			}
		}
	case []any:
		for i := len(val) - 1; i >= 0; i-- {
			if value, found := findEnvelopeInValue(val[i]); found {
				return value, found
			}
		}
	}
	return nil, false
}

// findEnvelopeInInput searches the top-level input object's §5.2 result
// fields, in order, for the strict result-envelope fence.
func findEnvelopeInInput(input map[string]any) (map[string]any, bool) {
	for _, field := range resultFields {
		v, ok := input[field]
		if !ok {
			continue
		}
		if value, found := findEnvelopeInValue(v); found {
			return value, found
		}
	}
	return nil, false
}

// findEnvelopeInTranscript reads a transcript file (subject to the same
// path-traversal hardening as findResolutionInTranscript) and searches it for
// the strict result-envelope fence.
func findEnvelopeInTranscript(transcriptPath string) (map[string]any, bool) {
	path, ok := validatePath(transcriptPath)
	if !ok {
		return nil, false
	}
	data, err := readFilePermissive(path)
	if err != nil || data == nil {
		return nil, false
	}
	content := string(data)
	if value, found := resultenvelope.Extract(content); found {
		return value, found
	}
	lines := strings.Split(content, "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if line == "" {
			continue
		}
		parsed := parseJsonText(line)
		if parsed == nil {
			continue
		}
		if value, found := findEnvelopeInValue(parsed); found {
			return value, found
		}
	}
	return nil, false
}

func adaptResultPayload(input map[string]any) (map[string]any, bool) {
	payload, _ := resolveResultPayload(input)
	adapted, ok, _ := resultenvelope.AdaptLegacyEnvelope(payload)
	return adapted, ok && adapted != nil
}

func adaptTranscriptContent(content string) (map[string]any, bool) {
	if adapted, ok, _ := resultenvelope.AdaptLegacyEnvelope(content); ok && adapted != nil {
		return adapted, true
	}
	lines := strings.Split(content, "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if line == "" {
			continue
		}
		parsed := parseJsonText(line)
		if parsed == nil {
			continue
		}
		if m, ok := parsed.(map[string]any); ok {
			if adapted, ok := adaptResultPayload(m); ok {
				return adapted, true
			}
		}
	}
	return nil, false
}

func resolveCandidateEnvelope(input map[string]any) (map[string]any, bool) {
	if message, ok := finalMessageOf(input); ok {
		return envelopeFromMessage(message)
	}
	envelope, found := findEnvelopeInInput(input)
	if !found {
		if tp, ok := resolveTranscriptPath(input); ok {
			envelope, found = findEnvelopeInTranscript(tp)
		}
	}
	if found && envelope != nil {
		if _, hasVersion := envelope["schema_version"]; !hasVersion {
			if adapted, ok, _ := resultenvelope.AdaptLegacyEnvelope(envelope); ok && adapted != nil {
				return adapted, true
			}
		}
		return envelope, true
	}

	if adapted, ok := adaptResultPayload(input); ok {
		return adapted, true
	}

	if tp, ok := resolveTranscriptPath(input); ok {
		path, valid := validatePath(tp)
		if valid {
			data, err := readFilePermissive(path)
			if err == nil && data != nil {
				if adapted, ok := adaptTranscriptContent(string(data)); ok && adapted != nil {
					return adapted, true
				}
			}
		}
	}

	return nil, false
}

// persistResultEnvelope extracts, validates, and (fill-gap) persists the
// phase's Result Envelope summary into the active change's state.yaml, per
// REQ-hooks-001/015. Strictly additive and fail-safe: any failure at any step (no
// fence, malformed JSON, schema-invalid, no active change, non-"sdd-" agent,
// lock/write failure) silently no-ops without panicking and without affecting
// the hook's stdout.
var projectPhaseCompletion = ProjectPhaseCompletion

func logProjectionFailure(err error) {
	// stderr is deliberately separate from hook stdout, which remains the
	// stable continuation protocol even when persistence fails.
	fmt.Fprintf(os.Stderr, "SubagentStop result-envelope projection failed: %v\n", err)
}

type activeChangeResolution struct {
	status       string
	activeChange *store.ActiveChange
}

func appendAmbiguousActiveChangeAudit(s *store.Store, input map[string]any) {
	event, err := json.Marshal(map[string]any{
		"timestamp":      resolveTimestampFromInput(input),
		"agent":          resolveAgentName(input),
		"event_type":     "subagent-stop-audit",
		"action":         "skip-change-scoped-observability",
		"reason":         "ambiguous-active-change",
		"authentication": "none",
	})
	if err == nil {
		_ = s.AppendRuntimeEvent(event)
	}
}

// resolveActiveChange selects a change-scoped target only when it is unique.
// SubagentStop has no attested change identity, so an ambiguous workspace is
// observable only: it emits one workspace-global audit and leaves all
// change-scoped state untouched.
func resolveActiveChange(input map[string]any, workspace string) activeChangeResolution {
	s := store.NewStore(workspace)
	activeChanges, err := s.FindActiveChanges()
	if err != nil {
		return activeChangeResolution{status: "resolution-failed"}
	}
	if len(activeChanges) > 1 {
		appendAmbiguousActiveChangeAudit(s, input)
		return activeChangeResolution{status: "ambiguous-active-change"}
	}

	// Preserve the legacy envelope recovery path only when no ambiguity was
	// found. Recovery can restore an otherwise undiscoverable single state.
	if err := s.RecoverOrphanStateBackups(); err != nil {
		return activeChangeResolution{status: "resolution-failed"}
	}
	activeChanges, err = s.FindActiveChanges()
	if err != nil {
		return activeChangeResolution{status: "resolution-failed"}
	}
	if len(activeChanges) == 1 {
		return activeChangeResolution{status: "single-active-change", activeChange: activeChanges[0]}
	}
	if len(activeChanges) > 1 {
		appendAmbiguousActiveChangeAudit(s, input)
		return activeChangeResolution{status: "ambiguous-active-change"}
	}
	return activeChangeResolution{status: "no-active-change"}
}

func persistResultEnvelope(input map[string]any, workspace string) {
	persistResultEnvelopeWithActiveChange(input, workspace, resolveActiveChange(input, workspace))
}

func persistResultEnvelopeWithActiveChange(input map[string]any, workspace string, resolution activeChangeResolution) {
	defer func() {
		// Fully fail-safe: envelope persistence must never crash SubagentStop
		// or affect its existing skill_resolution behavior/exit status.
		if recovered := recover(); recovered != nil {
			logProjectionFailure(fmt.Errorf("recovered projection panic: %v", recovered))
		}
	}()

	candidate, found := resolveCandidateEnvelope(input)
	if !found || candidate == nil {
		return
	}

	canonicalAgent := agentidentity.ResolveCanonicalAgent(resolveAgentName(input))
	statePhaseKey := derivePhaseKey(canonicalAgent)
	if statePhaseKey == "" {
		return
	}

	valid, _ := resultenvelope.ValidateForPhase(candidate, canonicalAgent)
	if !valid {
		return
	}

	if resolution.activeChange == nil {
		return
	}
	statePath := filepath.Join(resolution.activeChange.ChangeDirectory, "state.yaml")

	// The projector owns the complete state transition: reducer semantics,
	// replay hash, revision CAS boundary, advisory lock, and atomic commit.
	// Its result is logged only to stderr because SubagentStop is fail-safe.
	projection := projectPhaseCompletion(statePath, statePhaseKey, candidate, nil)
	if !projection.OK {
		logProjectionFailure(fmt.Errorf("%s: %s", projection.Outcome, projection.Error))
	}
}

// getValidInt checks if a value is a float64 (or int/int64) that represents a finite non-negative integer.
func getValidInt(v any) (int, bool) {
	if v == nil {
		return 0, false
	}
	switch val := v.(type) {
	case float64:
		if val >= 0 && val == float64(int(val)) {
			return int(val), true
		}
	case int:
		if val >= 0 {
			return val, true
		}
	case int64:
		if val >= 0 {
			return int(val), true
		}
	}
	return 0, false
}

func getNestedValue(obj any, pathStr string) any {
	parts := strings.Split(pathStr, ".")
	var current any = obj
	for _, part := range parts {
		m, ok := current.(map[string]any)
		if !ok {
			return nil
		}
		current, ok = m[part]
		if !ok {
			return nil
		}
	}
	return current
}

func resolveIntField(input map[string]any, paths []string) (int, bool) {
	for _, p := range paths {
		val := getNestedValue(input, p)
		if num, ok := getValidInt(val); ok {
			return num, true
		}
	}
	return 0, false
}

func resolveSegmentField(input map[string]any, paths []string) (string, bool) {
	for _, p := range paths {
		val := getNestedValue(input, p)
		if s, ok := val.(string); ok {
			return s, true
		}
	}
	return "", false
}

const maxCodexTokenCount = 1_000_000_000_000

var codexTokenFields = []string{
	"input_tokens",
	"cached_input_tokens",
	"output_tokens",
	"reasoning_output_tokens",
	"total_tokens",
}

type codexTokenUsage struct {
	values   map[string]int
	presence map[string]bool
}

func getValidCodexTokenCount(value any) (int, bool) {
	val, ok := value.(float64)
	if !ok || math.IsNaN(val) || math.IsInf(val, 0) || val < 0 || val > maxCodexTokenCount || val != math.Trunc(val) {
		return 0, false
	}
	return int(val), true
}

func resolveCodexTokenCountEvent(event map[string]any) *codexTokenUsage {
	var tokenEvent map[string]any
	if event["type"] == "event_msg" {
		payload, _ := event["payload"].(map[string]any)
		if payload == nil || payload["type"] != "token_count" {
			return nil
		}
		tokenEvent = payload
	} else if event["type"] == "token_count" {
		tokenEvent = event
	} else {
		return nil
	}

	info, _ := tokenEvent["info"].(map[string]any)
	if info == nil {
		return nil
	}
	usage, _ := info["last_token_usage"].(map[string]any)
	if usage == nil {
		usage, _ = info["total_token_usage"].(map[string]any)
	}
	if usage == nil {
		return nil
	}

	result := &codexTokenUsage{values: map[string]int{}, presence: map[string]bool{}}
	for _, field := range codexTokenFields {
		value, present := usage[field]
		result.presence[field] = present
		if !present {
			continue
		}
		parsed, valid := getValidCodexTokenCount(value)
		if !valid {
			return nil
		}
		result.values[field] = parsed
	}
	if !result.presence["input_tokens"] || !result.presence["output_tokens"] {
		return nil
	}
	return result
}

func resolveCodexTokenCountUsage(input map[string]any) *codexTokenUsage {
	for _, candidate := range []any{input, input["event"], input["event_msg"]} {
		if event, ok := candidate.(map[string]any); ok {
			if usage := resolveCodexTokenCountEvent(event); usage != nil {
				return usage
			}
		}
	}
	return nil
}

func parseCodexTokenCountTranscript(content []byte) *codexTokenUsage {
	lines := strings.Split(string(content), "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if line == "" {
			continue
		}
		var event map[string]any
		if json.Unmarshal([]byte(line), &event) != nil {
			continue
		}
		if usage := resolveCodexTokenCountEvent(event); usage != nil {
			return usage
		}
	}
	return nil
}

func readCodexTokenCountTranscript(transcriptPath string) *codexTokenUsage {
	cleaned, ok := validatePath(transcriptPath)
	if !ok {
		return nil
	}
	data, err := readFilePermissive(cleaned)
	if err != nil || data == nil {
		return nil
	}
	return parseCodexTokenCountTranscript(data)
}

func readCodexTokenCountFromRoot(workspace string) *codexTokenUsage {
	rootTranscriptPath := os.Getenv("OSPEC_CODEX_EVENTS_PATH")
	hostRunID := strings.TrimSpace(os.Getenv("OSPEC_BENCHMARK_RUN_ID"))
	if rootTranscriptPath == "" || hostRunID == "" || workspace == "" {
		return nil
	}
	expectedPath := filepath.Clean(filepath.Join(workspace, ".eval-capture", "codex-events.jsonl"))
	cleaned, ok := validatePath(rootTranscriptPath)
	if !ok || filepath.Clean(cleaned) != expectedPath {
		return nil
	}
	data, err := readStableRootTranscript(cleaned)
	if err != nil {
		return nil
	}
	return parseCodexTokenCountTranscript(data)
}

// NormalizeDispatchCostContext normalizes host input into standard cost fields.
// Exported for testing.
func NormalizeDispatchCostContext(input map[string]any) map[string]any {
	return normalizeDispatchCostContextWithUsage(input, resolveCodexTokenCountUsage(input))
}

func normalizeDispatchCostContextWithUsage(input map[string]any, tokenUsage *codexTokenUsage) map[string]any {
	// prompt
	prompt, ok := resolveIntField(input, []string{
		"telemetry.estimated_prompt_tokens",
		"estimated_prompt_tokens",
		"usage.prompt_tokens",
	})
	if !ok {
		if tokenUsage != nil {
			prompt = tokenUsage.values["input_tokens"]
			ok = tokenUsage.presence["input_tokens"]
		}
	}
	if !ok {
		segment, ok := resolveSegmentField(input, []string{"telemetry.prompt", "prompt"})
		if ok && len(segment) > 0 {
			prompt = (len(segment) + 3) / 4
		} else {
			prompt = 0
		}
	}

	// artifact
	artifact, ok := resolveIntField(input, []string{
		"telemetry.estimated_artifact_tokens",
		"estimated_artifact_tokens",
		"usage.artifact_tokens",
	})
	if !ok {
		segment, ok := resolveSegmentField(input, []string{"telemetry.artifact", "artifact"})
		if ok && len(segment) > 0 {
			artifact = (len(segment) + 3) / 4
		} else {
			artifact = 0
		}
	}

	// tool_output
	toolOutput, ok := resolveIntField(input, []string{
		"telemetry.estimated_tool_output_tokens",
		"estimated_tool_output_tokens",
		"usage.tool_output_tokens",
	})
	if !ok {
		segment, ok := resolveSegmentField(input, []string{"telemetry.tool_output", "tool_output"})
		if ok && len(segment) > 0 {
			toolOutput = (len(segment) + 3) / 4
		} else {
			toolOutput = 0
		}
	}

	// output
	output, ok := resolveIntField(input, []string{
		"telemetry.estimated_output_tokens",
		"estimated_output_tokens",
		"usage.output_tokens",
	})
	if !ok {
		if tokenUsage != nil {
			output = tokenUsage.values["output_tokens"]
			ok = tokenUsage.presence["output_tokens"]
		}
	}
	if !ok {
		segment, ok := resolveSegmentField(input, []string{"telemetry.output"})
		if !ok {
			if payload, present := resolveResultPayload(input); present {
				if s, isStr := payload.(string); isStr {
					segment = s
					ok = true
				} else {
					b, err := json.Marshal(payload)
					if err == nil {
						segment = string(b)
						ok = true
					}
				}
			}
		}
		if ok && len(segment) > 0 {
			output = (len(segment) + 3) / 4
		} else {
			output = 0
		}
	}

	// duration_ms
	duration, ok := resolveIntField(input, []string{"telemetry.duration_ms", "duration_ms"})
	if !ok {
		duration = 0
	}

	return map[string]any{
		"prompt":      prompt,
		"artifact":    artifact,
		"tool_output": toolOutput,
		"output":      output,
		"duration_ms": duration,
	}
}

// resolveCostFieldPresence reports only whether supported host fields were
// present. It deliberately excludes values and payload content from runtime
// diagnostics.
func resolveCostFieldPresence(input map[string]any, usages ...*codexTokenUsage) map[string]bool {
	var tokenUsage *codexTokenUsage
	if len(usages) > 0 {
		tokenUsage = usages[0]
	} else {
		tokenUsage = resolveCodexTokenCountUsage(input)
	}
	_, promptInt := resolveIntField(input, []string{
		"telemetry.estimated_prompt_tokens", "estimated_prompt_tokens", "usage.prompt_tokens",
	})
	_, promptSegment := resolveSegmentField(input, []string{"telemetry.prompt", "prompt"})
	_, artifactInt := resolveIntField(input, []string{
		"telemetry.estimated_artifact_tokens", "estimated_artifact_tokens", "usage.artifact_tokens",
	})
	_, artifactSegment := resolveSegmentField(input, []string{"telemetry.artifact", "artifact"})
	_, toolOutputInt := resolveIntField(input, []string{
		"telemetry.estimated_tool_output_tokens", "estimated_tool_output_tokens", "usage.tool_output_tokens",
	})
	_, toolOutputSegment := resolveSegmentField(input, []string{"telemetry.tool_output", "tool_output"})
	_, outputInt := resolveIntField(input, []string{
		"telemetry.estimated_output_tokens", "estimated_output_tokens", "usage.output_tokens",
	})
	_, outputSegment := resolveSegmentField(input, []string{"telemetry.output"})
	_, resultPresent := resolveResultPayload(input)
	_, duration := resolveIntField(input, []string{"telemetry.duration_ms", "duration_ms"})
	return map[string]bool{
		"prompt":      promptInt || promptSegment || (tokenUsage != nil && tokenUsage.presence["input_tokens"]),
		"artifact":    artifactInt || artifactSegment,
		"tool_output": toolOutputInt || toolOutputSegment,
		"output":      outputInt || outputSegment || resultPresent || (tokenUsage != nil && tokenUsage.presence["output_tokens"]),
		"duration_ms": duration,
	}
}

// PhaseCostDiagnostic returns bounded metadata for a phase-cost no-op. It is
// intentionally safe to expose to adapters: it never includes payload values.
func PhaseCostDiagnostic(input map[string]any, workspace string) map[string]any {
	canonical := agentidentity.ResolveCanonicalAgent(resolveAgentName(input))
	phase := ""
	if canonical != agentidentity.Unresolved {
		phase = agentidentity.DerivePhaseKey(canonical)
	}
	diagnostic := map[string]any{
		"status":         "skipped",
		"phase":          phase,
		"field_presence": resolveCostFieldPresence(input),
	}
	if phase == "" {
		diagnostic["reason"] = "unsupported-agent"
		return diagnostic
	}
	activeChanges, err := store.NewStore(workspace).FindActiveChanges()
	if err != nil || len(activeChanges) == 0 {
		diagnostic["reason"] = "no-active-change"
		return diagnostic
	}
	diagnostic["reason"] = "active-change-resolved"
	return diagnostic
}

// derivePhaseKey delegates to the shared agentidentity authority so the
// phase-key derivation rule lives in exactly one place. It takes an already
// canonical agent name and mirrors scripts/lib/agent-identity.js semantics
// byte-for-byte (strip "sdd-" / review self / "").
func derivePhaseKey(agentName string) string {
	return agentidentity.DerivePhaseKey(agentName)
}

// resolveResultPayload picks the first present §5.2 resultFields value from
// the dispatch input, unresolved/raw. Mirrors
// findEnvelopeInInput/findResolutionInInput's field-search order.
func resolveResultPayload(input map[string]any) (any, bool) {
	for _, field := range resultFields {
		if v, ok := input[field]; ok {
			return v, true
		}
	}
	return nil, false
}

// EstimateResultTokens estimates a token count for a dispatch result payload
// using the same ~4-bytes/token heuristic as the JS
// estimateTokens/estimateResultTokens helpers (REQ-hooks-001). `payload` is
// used as-is when it is already a string, else JSON-marshaled. The integer
// formula (len(str)+2)/4 is the integer form of Math.round(len/4), keeping
// est_tokens identical cross-runtime for any payload, including non-ASCII.
// Exported for cross-runtime parity testing.
func EstimateResultTokens(payload any) int {
	var str string
	switch v := payload.(type) {
	case string:
		str = v
	case nil:
		str = ""
	default:
		b, err := json.Marshal(v)
		if err != nil {
			// Unmarshalable payload (e.g. a value with no JSON representation)
			// degrades to zero tokens rather than propagating an error — the
			// caller (persistPhaseCost) still records a record with 0 tokens,
			// matching the fail-safe posture: an estimation quirk never blocks
			// the whole phase-cost append.
			str = ""
		} else {
			str = string(b)
		}
	}
	return (len(str) + 2) / 4
}

// resolveDispatchStatus resolves the dispatch's status for a phase-cost
// record: a valid json:result-envelope fence's `status` field, else the
// top-level input.status, else "unknown" (REQ-hooks-001/015 / design
// "Payload/status resolution").
func resolveDispatchStatus(input map[string]any) string {
	candidate, found := resolveCandidateEnvelope(input)
	if found && candidate != nil {
		canonicalAgent := agentidentity.ResolveCanonicalAgent(resolveAgentName(input))
		if valid, _ := resultenvelope.ValidateForPhase(candidate, canonicalAgent); valid {
			if s, ok := candidate["status"].(string); ok && s != "" {
				return s
			}
		}
		if status, _ := candidate["status"].(string); canonicalAgent == "sdd-spec" && status == "success" {
			return "blocked"
		}
	}
	if s, ok := input["status"].(string); ok && strings.TrimSpace(s) != "" {
		return s
	}
	return "unknown"
}

// persistPhaseCost appends one estimated-cost JSONL record for this dispatch
// to .ospec/session/{change}/phase-costs.jsonl (REQ-hooks-001), mirroring the
// fail-safe boundary and active-change resolution already used by
// persistResultEnvelope. Any failure (non-"sdd-" agent, no active change,
// marshal error, write/lock error, or a panic) silently no-ops without
// crashing and without affecting the hook's stdout.
func persistPhaseCost(input map[string]any, workspace string) {
	persistPhaseCostWithActiveChange(input, workspace, resolveActiveChange(input, workspace))
}

func persistPhaseCostWithActiveChange(input map[string]any, workspace string, resolution activeChangeResolution) {
	defer func() {
		_ = recover()
	}()

	canonicalAgentPhase := resolveAgentName(input)
	canonicalAgent := agentidentity.ResolveCanonicalAgent(canonicalAgentPhase)
	if canonicalAgent == agentidentity.Unresolved {
		return
	}
	statePhaseKey := derivePhaseKey(canonicalAgent)
	if statePhaseKey == "" {
		return
	}

	if resolution.activeChange == nil {
		return
	}
	changeName := resolution.activeChange.DirectoryName
	s := store.NewStore(workspace)

	tokenUsage := resolveCodexTokenCountUsage(input)
	if tokenUsage == nil {
		if transcriptPath, ok := resolveTranscriptPath(input); ok {
			tokenUsage = readCodexTokenCountTranscript(transcriptPath)
		}
	}
	if tokenUsage == nil {
		tokenUsage = readCodexTokenCountFromRoot(workspace)
	}
	ctx := normalizeDispatchCostContextWithUsage(input, tokenUsage)
	status := resolveDispatchStatus(input)

	pluginRoot := os.Getenv("OSPEC_PLUGIN_ROOT")
	if pluginRoot == "" {
		exePath, err := os.Executable()
		if err == nil {
			pluginRoot = filepath.Dir(filepath.Dir(exePath))
		}
	}
	modelTier := modelconfig.ResolveModelTier(canonicalAgent, pluginRoot)

	record := map[string]any{
		"phase":                        statePhaseKey,
		"agent":                        canonicalAgent,
		"estimated_prompt_tokens":      ctx["prompt"],
		"estimated_artifact_tokens":    ctx["artifact"],
		"estimated_tool_output_tokens": ctx["tool_output"],
		"estimated_output_tokens":      ctx["output"],
		"duration_ms":                  ctx["duration_ms"],
		"model_tier":                   modelTier,
		"status":                       status,
		"ts":                           time.Now().UTC().Format(time.RFC3339Nano),
	}
	record["host_binding"] = resolveHostBinding(input, workspace, record)
	presence := resolveCostFieldPresence(input, tokenUsage)
	reason := "cost-fields-observed"
	for _, present := range presence {
		if !present {
			reason = "cost-fields-unavailable"
			break
		}
	}
	costObservability := map[string]any{
		"reason":              reason,
		"field_presence":      presence,
		"host_binding_status": record["host_binding"].(map[string]any)["status"],
	}
	if tokenUsage != nil {
		costObservability["reason"] = "codex-token-count-observed"
		costObservability["token_count_presence"] = tokenUsage.presence
	}
	record["cost_observability"] = costObservability
	line, marshalErr := json.Marshal(record)
	if marshalErr != nil {
		return
	}
	_ = s.AppendPhaseCost(changeName, line)
}

// resolveAgentName picks the best agent name field from input.
func resolveAgentName(input map[string]any) string {
	for _, field := range []string{"agent_type", "agent_name", "agent", "agent_id"} {
		if v := input[field]; v != nil {
			if s := strings.TrimSpace(fmt.Sprintf("%v", v)); s != "" {
				return s
			}
		}
	}
	return "unknown"
}

// resolveTimestampFromInput gets timestamp from input or falls back to now.
func resolveTimestampFromInput(input map[string]any) string {
	v, _ := input["timestamp"].(string)
	if timestamp := strings.TrimSpace(v); timestamp != "" {
		return timestamp
	}
	return time.Now().UTC().Format(time.RFC3339Nano)
}

func (h *subagentStopHandler) Run(stdin []byte) ([]byte, int) {
	var input map[string]any
	if err := json.Unmarshal(stdin, &input); err != nil {
		msg := fmt.Sprintf("SubagentStop observability failed: %s", err.Error())
		b, _ := json.Marshal(map[string]any{"continue": true, "systemMessage": msg})
		return b, 0
	}
	return runSubagentStop(input)
}

func runSubagentStop(input map[string]any) ([]byte, int) {
	cwd, _ := input["cwd"].(string)
	workspace := resolveCwd(cwd)
	// Resolve once so ambiguity produces exactly one workspace-global audit for
	// both change-scoped lanes. The result never changes the hook stdout.
	activeChangeResolution := resolveActiveChange(input, workspace)

	// REQ-hooks-001: attempt the strict result-envelope fence extract/validate/
	// persist step BEFORE the existing skill_resolution evaluation below. This
	// is a pure side effect (state.yaml write) and never alters this
	// function's return value or the hook's stdout.
	persistResultEnvelopeWithActiveChange(input, workspace, activeChangeResolution)
	// REQ-hooks-001: per-dispatch phase-cost recording. Same fail-safe/
	// ordering contract as persistResultEnvelope above — pure side effect,
	// never alters this function's return value or the hook's stdout.
	persistPhaseCostWithActiveChange(input, workspace, activeChangeResolution)

	// §5.2 order: the input's own field, then the subagent's final message
	// alone when the host passes it (REQ-hooks-033), else the result fields
	// and the transcript.
	resolution := ""
	if direct, ok := input["skill_resolution"]; ok {
		resolution = NormalizeResolution(direct)
	}
	message, hasMessage := finalMessageOf(input)
	if resolution == "" && hasMessage {
		resolution = findTextResolution(message)
	}
	if resolution == "" && !hasMessage {
		resolution = findResolutionInInput(input)
	}
	if resolution == "" && !hasMessage {
		if tp, ok := resolveTranscriptPath(input); ok {
			res, err := findResolutionInTranscript(tp)
			if err != nil {
				msg := fmt.Sprintf("SubagentStop observability failed: %s", err.Error())
				b, _ := json.Marshal(map[string]any{"continue": true, "systemMessage": msg})
				return b, 0
			}
			resolution = res
		}
	}

	if !IsDegradedResolution(resolution) {
		// Healthy or unavailable — no event.
		b, _ := json.Marshal(map[string]bool{"continue": true})
		return b, 0
	}

	event := map[string]any{
		"timestamp":        resolveTimestampFromInput(input),
		"agent":            resolveAgentName(input),
		"skill_resolution": resolution,
		"action":           "refresh-registry-next-delegation",
	}

	s := store.NewStore(workspace)

	eventBytes, _ := json.Marshal(event)
	if err := s.AppendRuntimeEvent(eventBytes); err != nil {
		msg := fmt.Sprintf("SubagentStop observability failed: %s", err.Error())
		b, _ := json.Marshal(map[string]any{"continue": true, "systemMessage": msg})
		return b, 0
	}

	b, _ := json.Marshal(map[string]any{
		"continue":      true,
		"systemMessage": "Subagent skill resolution degraded; refresh the skill registry before the next delegation.",
	})
	return b, 0
}
