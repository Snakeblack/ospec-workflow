// Package iddsession is the Go port of scripts/hooks/lib/idd-session.js
// (E1.12 session-hook-idd): what the Stop and PreCompact hooks know about the
// open IDD changes of a workspace and the next step `ospec next` gives each.
//
// It reads idd/<change>/state.yaml (idd-state/v1, written by the ospec CLI as
// JSON) and never writes, locks or recovers it: an unreadable state is
// skipped. The next step mirrors nextForChange of scripts/lib/idd-next.js;
// the golden cases of internal/testdata/idd-session/ keep both byte-identical.
package iddsession

import (
	_ "embed"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	changeRoot  = "idd"
	archiveDir  = "archive"
	stateFile   = "state.yaml"
	stateSchema = "idd-state/v1"
)

var changeIDPattern = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)

// catalogJSON is the IDD catalog the CLI emits (scripts/lib/idd-catalog.js,
// E1.42): Go keeps no list of its own, and idd-catalog.test.js fails while
// the file is stale.
//
//go:embed catalog.json
var catalogJSON []byte

type catalogFile struct {
	ChangePlaceholder string `json:"change_placeholder"`
	Signals           []struct {
		ID         string `json:"id"`
		Obligation string `json:"obligation"`
	} `json:"signals"`
	Obligations []struct {
		ID       string `json:"id"`
		Evidence string `json:"evidence"`
		How      string `json:"how"`
	} `json:"obligations"`
	WorkOrder          []string `json:"work_order"`
	Gates              []string `json:"gates"`
	ChecksRequired     []string `json:"checks_required"`
	SignalSources      []string `json:"signal_sources"`
	IntentKinds        []string `json:"intent_kinds"`
	ObligationStatuses []string `json:"obligation_statuses"`
	GateStatuses       []string `json:"gate_statuses"`
	RiskLevels         []string `json:"risk_levels"`
	RiskTable          struct {
		Kinds   map[string]string `json:"kinds"`
		Signals map[string]string `json:"signals"`
	} `json:"risk_table"`
	AnswerRetractable []string `json:"answer_retractable_signals"`
}

var (
	changePlaceholder string
	// workOrder is WORK_ORDER of idd-next.js: the order pending obligations are worked.
	workOrder []string
	// gateOrder is GATES of idd-contract.js.
	gateOrder []string
	// evidenceKinds is the obligation → evidence kind catalog of idd-contract.js.
	evidenceKinds = map[string]string{}
	// how is HOW of idd-next.js, with changePlaceholder for the change id.
	how = map[string]string{}
	// checksRequired is CHECKS_REQUIRED of idd-next.js.
	checksRequired map[string]bool
	// signalIDs, intentKinds and the status sets are the catalog of idd-contract.js.
	signalIDs          = map[string]bool{}
	signalSources      map[string]bool
	intentKinds        map[string]bool
	obligationStatuses map[string]bool
	gateStatuses       map[string]bool
	// riskLevels is RISK_LEVELS of idd-contract.js, from the lowest, and
	// riskKinds and riskSignals its RISK_TABLE: the level of each kind and
	// signal (E1.79). A feature of the highest level owes a question (E1.75).
	riskLevels  []string
	riskKinds   map[string]string
	riskSignals map[string]string
	// answerRetractable is ANSWER_RETRACTABLE_SIGNALS of idd-contract.js, and
	// signalObligation the obligation each signal derives.
	answerRetractable map[string]bool
	signalObligation  = map[string]string{}
)

func setOf(ids []string) map[string]bool {
	set := make(map[string]bool, len(ids))
	for _, id := range ids {
		set[id] = true
	}
	return set
}

func init() {
	var catalog catalogFile
	if err := json.Unmarshal(catalogJSON, &catalog); err != nil {
		panic("iddsession: failed to parse embedded catalog.json: " + err.Error())
	}
	changePlaceholder = catalog.ChangePlaceholder
	workOrder = catalog.WorkOrder
	gateOrder = catalog.Gates
	for _, signal := range catalog.Signals {
		signalIDs[signal.ID] = true
		signalObligation[signal.ID] = signal.Obligation
	}
	for _, obligation := range catalog.Obligations {
		evidenceKinds[obligation.ID] = obligation.Evidence
		how[obligation.ID] = obligation.How
	}
	checksRequired = setOf(catalog.ChecksRequired)
	signalSources = setOf(catalog.SignalSources)
	intentKinds = setOf(catalog.IntentKinds)
	obligationStatuses = setOf(catalog.ObligationStatuses)
	gateStatuses = setOf(catalog.GateStatuses)
	riskLevels = catalog.RiskLevels
	riskKinds = catalog.RiskTable.Kinds
	riskSignals = catalog.RiskTable.Signals
	answerRetractable = setOf(catalog.AnswerRetractable)
}

type idStatus struct {
	ID     string `json:"id"`
	Status string `json:"status"`
}

// State holds the fields of idd-state/v1 the session files need.
type State struct {
	Schema string `json:"schema"`
	Change string `json:"change"`
	Mode   string `json:"mode"`
	Status string `json:"status"`
	Intent *struct {
		Request *string `json:"request"`
		Kind    *string `json:"kind"`
		Summary *string `json:"summary"`
	} `json:"intent"`
	Facts *struct {
		Coverage json.RawMessage `json:"coverage"`
	} `json:"facts"`
	PauseReason json.RawMessage `json:"pause_reason"`
	Plan        json.RawMessage `json:"plan"`
	Signals     []*struct {
		ID     string `json:"id"`
		Reason string `json:"reason"`
		Source string `json:"source"`
	} `json:"signals"`
	Obligations []*idStatus       `json:"obligations"`
	Gates       []*idStatus       `json:"gates"`
	Evidence    []json.RawMessage `json:"evidence"`
	Runs        []json.RawMessage `json:"runs"`
	// RiskRaise is the level the model raised the change to (E1.79).
	RiskRaise *struct {
		Level  string `json:"level"`
		Reason string `json:"reason"`
	} `json:"risk_raise"`
}

// Entry is an open IDD change with the next step the session files show:
// Action is the step's action and GateOpen whether a gate waits for the user
// (E1.51).
type Entry struct {
	Change     string
	State      *State
	NextAction string
	Action     string
	GateOpen   bool
}

// Read returns the open IDD changes of workspace, by id, with their next
// step. Whatever it cannot read is skipped, so it never fails (spec §4.7).
func Read(workspace string) []Entry {
	states := OpenChanges(workspace)
	if len(states) == 0 {
		return nil
	}
	hasChecks := checksDeclared(workspace)
	entries := make([]Entry, 0, len(states))
	for _, state := range states {
		entries = append(entries, Entry{
			Change:     state.Change,
			State:      state,
			NextAction: DescribeStep(state, hasChecks),
			Action:     StepAction(state, hasChecks),
			GateOpen:   len(state.OpenGates()) > 0,
		})
	}
	return entries
}

// OpenChanges lists the readable open changes under idd/, sorted by id.
func OpenChanges(workspace string) []*State {
	entries, err := os.ReadDir(filepath.Join(workspace, changeRoot))
	if err != nil {
		return nil // unreadable idd/: no open IDD change (spec §4.7)
	}
	var ids []string
	for _, entry := range entries {
		if entry.IsDir() && entry.Name() != archiveDir {
			ids = append(ids, entry.Name())
		}
	}
	sort.Strings(ids)
	var states []*State
	for _, id := range ids {
		if state := readOpenState(workspace, id); state != nil {
			states = append(states, state)
		}
	}
	return states
}

// readOpenState returns the open state of change id, or nil when it is
// missing, a directory, unreadable, malformed or not open (spec §4.7).
func readOpenState(workspace, id string) *State {
	if !changeIDPattern.MatchString(id) {
		return nil
	}
	raw, err := os.ReadFile(filepath.Join(workspace, changeRoot, id, stateFile))
	if err != nil {
		return nil
	}
	var state State
	if err := json.Unmarshal(raw, &state); err != nil || !state.valid(id) {
		return nil
	}
	return &state
}

func isObject(raw json.RawMessage) bool {
	trimmed := strings.TrimSpace(string(raw))
	return strings.HasPrefix(trimmed, "{")
}

// validPlan mirrors validatePlan of idd-contract.js: absent, or an object
// with exactly paths, work_units (at least 1), decision and operations, plus
// the texts of its decisions when there is one (E4.16).
func validPlan(raw json.RawMessage) bool {
	if len(raw) == 0 {
		return true
	}
	var keys map[string]json.RawMessage
	if json.Unmarshal(raw, &keys) != nil {
		return false
	}
	var plan struct {
		Paths      *[]string `json:"paths"`
		WorkUnits  *int      `json:"work_units"`
		Decision   *bool     `json:"decision"`
		Operations *[]string `json:"operations"`
		Decisions  *[]string `json:"decisions"`
	}
	if json.Unmarshal(raw, &plan) != nil || plan.Paths == nil || plan.WorkUnits == nil || plan.Decision == nil || plan.Operations == nil {
		return false
	}
	fields := 4
	lists := [][]string{*plan.Paths, *plan.Operations}
	if _, ok := keys["decisions"]; ok {
		if plan.Decisions == nil || len(*plan.Decisions) == 0 || !*plan.Decision {
			return false
		}
		fields = 5
		lists = append(lists, *plan.Decisions)
	}
	if len(keys) != fields {
		return false
	}
	for _, list := range lists {
		for _, entry := range list {
			if entry == "" {
				return false
			}
		}
	}
	return *plan.WorkUnits >= 1
}

// valid checks the shape and the catalog the session files rely on, so the
// Go hooks only render ids and statuses the CLI could have written. It is a
// subset of validateState: a state it accepts renders only catalog text.
func (s *State) valid(id string) bool {
	if s.Schema != stateSchema || s.Mode != "idd" || s.Change != id || s.Status != "open" || s.Intent == nil || !validPlan(s.Plan) {
		return false
	}
	if len(s.PauseReason) > 0 {
		var reason string
		if json.Unmarshal(s.PauseReason, &reason) != nil || strings.TrimSpace(reason) == "" {
			return false
		}
	}
	for _, signal := range s.Signals {
		if signal == nil || !signalIDs[signal.ID] || !signalSources[signal.Source] || signal.Reason == "" {
			return false
		}
	}
	for _, obligation := range s.Obligations {
		if obligation == nil || evidenceKinds[obligation.ID] == "" || !obligationStatuses[obligation.Status] {
			return false
		}
	}
	for _, gate := range s.Gates {
		if gate == nil || indexOf(gateOrder, gate.ID) == len(gateOrder) || !gateStatuses[gate.Status] {
			return false
		}
	}
	for _, entries := range [][]json.RawMessage{s.Evidence, s.Runs} {
		for _, entry := range entries {
			if !isObject(entry) {
				return false
			}
		}
	}
	// A raise names a level above the lowest, with its reason.
	if s.RiskRaise != nil {
		if rank := indexOf(riskLevels, s.RiskRaise.Level); rank == 0 || rank == len(riskLevels) || strings.TrimSpace(s.RiskRaise.Reason) == "" {
			return false
		}
	}
	if s.gateOpen("ambiguous-intent") {
		return s.Intent.Kind == nil && text(s.Intent.Request) != ""
	}
	return s.Intent.Kind != nil && intentKinds[*s.Intent.Kind] && text(s.Intent.Summary) != ""
}

var (
	checksSection = regexp.MustCompile(`^checks:\s*$`)
	checkEntry    = regexp.MustCompile(`^\s+[A-Za-z0-9_-]+:\s*[^\s#]`)
	commentLine   = regexp.MustCompile(`^\s*#`)
	newline       = regexp.MustCompile(`\r?\n`)
)

// CountDeclaredChecks counts the `name: command` lines under the top-level
// `checks:` section of idd/config.yaml, as countDeclaredChecks does.
func CountDeclaredChecks(text string) int {
	inChecks := false
	count := 0
	for _, line := range newline.Split(text, -1) {
		if strings.TrimSpace(line) == "" || commentLine.MatchString(line) {
			continue
		}
		if first, _ := utf8.DecodeRuneInString(line); !unicode.IsSpace(first) {
			inChecks = checksSection.MatchString(line)
			continue
		}
		if inChecks && checkEntry.MatchString(line) {
			count++
		}
	}
	return count
}

// checksDeclared reports whether idd/config.yaml declares a check; an
// unreadable configuration declares none.
func checksDeclared(workspace string) bool {
	raw, err := os.ReadFile(filepath.Join(workspace, changeRoot, "config.yaml"))
	return err == nil && CountDeclaredChecks(string(raw)) > 0
}

func indexOf(list []string, id string) int {
	for i, entry := range list {
		if entry == id {
			return i
		}
	}
	return len(list)
}

func (s *State) gateOpen(id string) bool {
	for _, gate := range s.Gates {
		if gate.ID == id && gate.Status == "open" {
			return true
		}
	}
	return false
}

// PendingObligations returns the pending obligations in work order.
func (s *State) PendingObligations() []string {
	var pending []string
	for _, obligation := range s.Obligations {
		if obligation.Status == "pending" {
			pending = append(pending, obligation.ID)
		}
	}
	sort.SliceStable(pending, func(i, j int) bool { return indexOf(workOrder, pending[i]) < indexOf(workOrder, pending[j]) })
	return pending
}

// OpenGates returns the open gates in gate order.
func (s *State) OpenGates() []string {
	var open []string
	for _, gate := range s.Gates {
		if gate.Status == "open" {
			open = append(open, gate.ID)
		}
	}
	sort.SliceStable(open, func(i, j int) bool { return indexOf(gateOrder, open[i]) < indexOf(gateOrder, open[j]) })
	return open
}

// planDeclared mirrors planDeclared of idd-next.js.
func (s *State) planDeclared() bool {
	if len(s.Plan) > 0 && string(s.Plan) != "null" {
		return true
	}
	for _, signal := range s.Signals {
		if signal.Source == "diff" {
			return true
		}
	}
	return len(s.Runs) > 0
}

// RiskLevel mirrors riskOf of idd-contract.js (E1.79): the highest of the
// level of the kind, the level of each recorded signal and the level the model
// raised the change to, from the table of catalog.json. It is "" while the
// intent has no kind.
func (s *State) RiskLevel() string {
	if s.Intent == nil || s.Intent.Kind == nil {
		return ""
	}
	level, ok := riskKinds[*s.Intent.Kind]
	if !ok {
		return ""
	}
	rank := indexOf(riskLevels, level)
	raise := func(candidate string) {
		if next := indexOf(riskLevels, candidate); next < len(riskLevels) && next > rank {
			level, rank = candidate, next
		}
	}
	for _, signal := range s.Signals {
		raise(riskSignals[signal.ID])
	}
	if s.RiskRaise != nil {
		raise(s.RiskRaise.Level)
	}
	return level
}

// owesQuestion mirrors owedQuestion of idd-contract.js (E1.75, E1.79): an
// open feature of the highest risk level whose coverage asks no category,
// unless a gate before open-facts is open.
func (s *State) owesQuestion() bool {
	if s.Status != "open" || s.Intent == nil || s.Intent.Kind == nil || *s.Intent.Kind != "feature" || s.Facts == nil {
		return false
	}
	var coverage []json.RawMessage
	if json.Unmarshal(s.Facts.Coverage, &coverage) != nil || coverage == nil {
		return false
	}
	for _, raw := range coverage {
		var entry map[string]json.RawMessage
		if json.Unmarshal(raw, &entry) != nil {
			continue
		}
		// typeof question === "string": null or another type does not ask.
		if question := strings.TrimSpace(string(entry["question"])); strings.HasPrefix(question, "\"") {
			return false
		}
	}
	if s.RiskLevel() != riskLevels[len(riskLevels)-1] {
		return false
	}
	openFacts := indexOf(gateOrder, "open-facts")
	for _, gate := range s.Gates {
		if gate.Status == "open" && indexOf(gateOrder, gate.ID) < openFacts {
			return false
		}
	}
	return true
}

// StepAction is the action of nextForChange of idd-next.js for an open
// change (E1.51).
func StepAction(s *State, hasChecks bool) string {
	if len(s.PauseReason) > 0 {
		return "paused"
	}
	if s.owesQuestion() {
		return "ask-open-facts"
	}
	// Every gate is the user's decision, taken before the work it decides.
	if len(s.OpenGates()) > 0 {
		return "resolve-gate"
	}
	if !s.planDeclared() {
		return "declare-plan"
	}
	if pending := s.PendingObligations(); len(pending) > 0 {
		if !hasChecks && checksRequired[pending[0]] {
			return "configure-checks"
		}
		return "satisfy-obligation"
	}
	return "close"
}

// answerSignalOf is answerSignalOf of idd-next.js: the active signal the
// user's answer may retract that derives obligation, or "".
func (s *State) answerSignalOf(obligation string) string {
	for _, signal := range s.Signals {
		if answerRetractable[signal.ID] && signalObligation[signal.ID] == obligation {
			return signal.ID
		}
	}
	return ""
}

// answerWayOut is answerWayOut of idd-session.js: only the diff says whether
// the user's answer applies, and ospec next reads it.
func (s *State) answerWayOut(obligation string) string {
	signal := s.answerSignalOf(obligation)
	if signal == "" {
		return ""
	}
	return " If `" + signal + "` may be a false positive, `ospec next --change " + s.Change + "` says whether the user's answer can retract it instead."
}

// DescribeStep is describeStep of idd-session.js: the next step of an open
// change, as one line of the session files.
func DescribeStep(s *State, hasChecks bool) string {
	change := s.Change
	switch StepAction(s, hasChecks) {
	case "paused":
		return "Paused. Wait for the user's explicit request before running `ospec resume --change " + change + "`."
	case "resolve-gate":
		return "Resolve the `" + s.OpenGates()[0] + "` gate with the user: `ospec next --change " + change + "` shows what to ask."
	case "declare-plan":
		return "Declare the plan: `ospec signals --change " + change + " [--path <file>]... [--work-units <n>] [--decision \"<text>\"]... [--operation <op>]`."
	case "configure-checks":
		return "Configure the project checks before `checks-pass`: `ospec next --change " + change + "` proposes the command, which needs the user's approval."
	case "satisfy-obligation":
		first := s.PendingObligations()[0]
		return "Satisfy `" + first + "` with " + evidenceKinds[first] + " evidence: " + strings.ReplaceAll(how[first], changePlaceholder, change) + "." + s.answerWayOut(first)
	case "close":
		return "Close it: `ospec close --change " + change + "`."
	default:
		return "Run `ospec next --change " + change + "`."
	}
}

func renderList(values []string) string {
	if len(values) == 0 {
		return "- None"
	}
	lines := make([]string, len(values))
	for i, value := range values {
		lines[i] = "- " + value
	}
	return strings.Join(lines, "\n")
}

func text(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

// RenderSummary is renderIddSummary of idd-session.js: the detailed session
// summary PreCompact writes for an open IDD change.
func RenderSummary(s *State, nextAction string) string {
	intent := "ambiguous: " + text(s.Intent.Request)
	if s.Intent.Kind != nil && *s.Intent.Kind != "" {
		intent = *s.Intent.Kind + ": " + text(s.Intent.Summary)
	}
	// The level alone, as status prints it (E1.81); none while ambiguous.
	risk := s.RiskLevel()
	if risk == "" {
		risk = "None"
	}
	return strings.Join([]string{
		"# Session Summary",
		"",
		"## Active change",
		"`" + s.Change + "` (IDD)",
		"",
		"## Intent",
		intent,
		"",
		"## Risk level",
		risk,
		"",
		"## Pending obligations",
		renderList(s.PendingObligations()),
		"",
		"## Open gates",
		renderList(s.OpenGates()),
		"",
		"## Next recommended action",
		nextAction,
		"",
	}, "\n")
}
