// export_test.go — test-only exports for the hooks_test (external) package.
// This file is compiled only during `go test` runs.
package hooks

import "context"

// SetGitRunnerForTest replaces the package-level git runner and returns a
// restore function. Use with `defer restore()` in tests.
//
// This follows the standard Go export_test.go idiom: internal test file (package
// hooks) whose symbols are accessible to external tests (package hooks_test).
var SetGitRunnerForTest = func(fn func(ctx context.Context, args []string) (string, error)) (restore func()) {
	old := gitRunner
	gitRunner = fn
	return func() { gitRunner = old }
}

// CompactInstructionsForTest renders the PreCompact summary instructions for
// changes given as {id, next step, session summary path}.
func CompactInstructionsForTest(transcriptPath string, changes [][3]string) string {
	list := make([]compactChange, 0, len(changes))
	for _, c := range changes {
		list = append(list, compactChange{id: c[0], next: c[1], summary: c[2]})
	}
	return compactInstructions(transcriptPath, list)
}

var ResolveDispatchStatusForTest = resolveDispatchStatus
var PersistResultEnvelopeForTest = persistResultEnvelope

// SetCountTurnForTest replaces how a Stop counts its turn end, and returns a
// restore function.
func SetCountTurnForTest(fn func(workspace string) error) (restore func()) {
	old := countTurn
	countTurn = fn
	return func() { countTurn = old }
}

// CountTurnEndForTest is the real count, for a replacement that fails after it.
var CountTurnEndForTest = countTurnEnd

// SetUncountTurnForTest replaces how a Stop that asks to continue takes back
// its turn end, and returns a restore function.
func SetUncountTurnForTest(fn func(workspace string) error) (restore func()) {
	old := uncountTurn
	uncountTurn = fn
	return func() { uncountTurn = old }
}

// SetHostOSForTest replaces the system whose shell reads the commands, and
// returns a restore function.
func SetHostOSForTest(name string) (restore func()) {
	old := hostOS
	hostOS = name
	return func() { hostOS = old }
}

// WithoutTextArgumentsForTest reads a command line without the text it only carries (E1.116).
var WithoutTextArgumentsForTest = withoutTextArguments

// NudgeFingerprint exposes the open-change nudge fingerprint (E1.51) to the
// shared cases of internal/testdata/idd-nudge/.
var NudgeFingerprint = nudgeFingerprint

// CallKeyForTest computes the key of an automatic run's approval (E1.111).
var CallKeyForTest = callKey

// SetBeforeAutoRequestOpenForTest runs fn between the check of an automatic
// run's request file and its opening, and returns a restore function.
func SetBeforeAutoRequestOpenForTest(fn func(file string)) (restore func()) {
	old := beforeAutoRequestOpen
	beforeAutoRequestOpen = fn
	return func() { beforeAutoRequestOpen = old }
}
