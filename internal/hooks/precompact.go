// pre-compact hook handler.
// Ports runPreCompact from scripts/hooks/pre-compact.js.
// Always exits 0. Emits {"continue":true}, or, with OSPEC_SUMMARY_INSTRUCTIONS=1,
// plain-text instructions for the compaction summary. Uses internal/store +
// internal/yamllite.
package hooks

import (
	"cmp"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"github.com/snakeblack/ospec-workflow/internal/iddsession"
	"github.com/snakeblack/ospec-workflow/internal/store"
	"github.com/snakeblack/ospec-workflow/internal/yamllite"
)

func init() {
	Register(&preCompactHandler{})
}

type preCompactHandler struct{}

func (h *preCompactHandler) Name() string { return "pre-compact" }

// phaseRanks mirrors PHASE_RANKS in pre-compact.js.
var phaseRanks = map[string]int{
	"explore":     1,
	"exploration": 1,
	"propose":     2,
	"proposal":    2,
	"spec":        3,
	"specs":       3,
	"design":      3,
	"tasks":       4,
	"apply":       5,
	"verify":      6,
	"archive":     7,
}

// artifactCandidates mirrors ARTIFACT_CANDIDATES in pre-compact.js.
type artifactCandidate struct {
	relativePath string
	rank         int
}

var artifactCandidates = []artifactCandidate{
	{"exploration.md", 1},
	{"proposal-lite.md", 2},
	{"proposal.md", 2},
	{"design.md", 3},
	{"tasks.md", 4},
	{"apply-progress.md", 5},
	{"verify-report.md", 6},
	{"archive-report.md", 7},
}

func (h *preCompactHandler) Run(stdin []byte) ([]byte, int) {
	instructions := os.Getenv(summaryInstructionsEnv) == "1"
	var input struct {
		Cwd            string `json:"cwd"`
		TranscriptPath any    `json:"transcript_path"`
	}
	if err := json.Unmarshal(stdin, &input); err != nil {
		return preCompactFailure(instructions, "", err), 0
	}
	transcriptPath, _ := input.TranscriptPath.(string)

	warn, changes, err := runPreCompact(input.Cwd)
	if err != nil {
		return preCompactFailure(instructions, transcriptPath, err), 0
	}

	if instructions {
		if warn != "" {
			fmt.Fprintln(os.Stderr, warn)
		}
		return []byte(compactInstructions(transcriptPath, changes)), 0
	}
	if warn != "" {
		b, _ := json.Marshal(map[string]any{"continue": true, "systemMessage": warn})
		return b, 0
	}
	b, _ := json.Marshal(map[string]bool{"continue": true})
	return b, 0
}

// preCompactFailure answers a failed run: the JSON systemMessage, or, when the
// host reads instructions, the general ones with the error on stderr, since
// Claude Code discards a PreCompact systemMessage.
func preCompactFailure(instructions bool, transcriptPath string, err error) []byte {
	message := fmt.Sprintf("PreCompact could not persist the session summary: %s", err.Error())
	if !instructions {
		return continueWithError(message)
	}
	fmt.Fprintln(os.Stderr, message)
	return []byte(compactInstructions(transcriptPath, nil))
}

// runPreCompact returns (walkWarning, open IDD changes, error). walkWarning is
// non-empty when collectSpecArtifactsPC encountered a Walk error during
// artifact discovery. The caller surfaces it as a non-blocking systemMessage
// (continue:true, exit 0) or on stderr.
func runPreCompact(cwd string) (string, []compactChange, error) {
	workspace := resolveCwd(cwd)
	s := store.NewStore(workspace)

	changes, err := s.FindActiveChanges()
	if err != nil {
		return "", nil, err
	}
	idd := iddsession.Read(workspace)
	if len(changes) == 0 && len(idd) == 0 {
		return "", nil, nil // no active change → silently skip
	}

	walkWarning := ""
	if len(changes) > 0 {
		walkWarning, err = writeSddSummaryPC(s, workspace, changes[0])
		if err != nil {
			return "", nil, err
		}
	}
	// E1.12: one detailed summary per open IDD change (spec §4.7).
	open := make([]compactChange, 0, len(idd))
	for _, entry := range idd {
		if _, err := s.WriteSessionSummary(entry.Change, iddsession.RenderSummary(entry.State, entry.NextAction)); err != nil {
			return "", nil, err
		}
		open = append(open, compactChange{id: entry.Change, next: entry.NextAction, summary: detailedSummaryPath(s, workspace, entry.Change)})
	}
	return walkWarning, open, nil
}

// summaryInstructionsEnv is "1" only for the Claude Code PreCompact, whose
// build passes --summary-instructions to the launcher (target-transform.js):
// that host uses the plain-text stdout of the hook as instructions for the
// compaction summary.
const summaryInstructionsEnv = "OSPEC_SUMMARY_INSTRUCTIONS"

// compactBudget keeps the instructions under the host's limit of 10,000
// characters per hook; bytes never undercount characters.
const compactBudget = 9000

// compactInstructionsHead mirrors COMPACT_INSTRUCTIONS_HEAD in pre-compact.js.
const compactInstructionsHead = "These instructions come from the ospec PreCompact hook. If the user gave instructions of their own for this compaction, theirs come first.\n" +
	"\n" +
	"Write the summary in the language of the conversation and keep what the work cannot resume without:\n" +
	"- The user's instructions, preferences and answers, quoted word for word, each with the question it answered.\n" +
	"- Every decision taken with its reason, and the options the user turned down.\n" +
	"- The task in progress: the change, branch, pull request and CI state, what is done and verified, and what is still pending.\n" +
	"- The files created or changed, and what changed in each one.\n" +
	"- The questions still waiting for the user, and the approvals still missing.\n" +
	"- The memory keys, issue and pull request numbers and commit hashes cited.\n" +
	"- The errors found, and how each one was solved or that it is still open.\n" +
	"- The exact next step.\n"

// compactChange is an open IDD change as the summary instructions name it.
type compactChange struct {
	id      string
	next    string
	summary string
}

// compactInstructions renders the instructions for the compaction summary:
// what to keep, where the transcript stays and the open IDD changes, within
// compactBudget.
func compactInstructions(transcriptPath string, changes []compactChange) string {
	var b strings.Builder
	b.WriteString(compactInstructionsHead)
	if transcriptPath != "" {
		fmt.Fprintf(&b, "\nThe full transcript stays on disk at %s: name that path in the summary, so details can be read back from it.\n", transcriptPath)
	}
	if len(changes) == 0 {
		return b.String()
	}
	b.WriteString("\nOpen IDD changes, whose state stays on disk; `ospec next --change <id>` resumes each one:\n")
	for i, change := range changes {
		line := fmt.Sprintf("- `%s`: %s (session summary: %s)\n", change.id, change.next, change.summary)
		if b.Len()+len(line) > compactBudget {
			fmt.Fprintf(&b, "- %d more open changes: `ospec status` lists them.\n", len(changes)-i)
			break
		}
		b.WriteString(line)
	}
	return b.String()
}

// writeSddSummaryPC writes the session summary of the selected SDD change and
// returns the artifact walk warning, if any.
func writeSddSummaryPC(s *store.Store, workspace string, activeChange *store.ActiveChange) (string, error) {
	changeName := yamllite.ExtractFirstScalar(activeChange.Content, [][]string{
		{"change", "name"},
	})
	if changeName == "" {
		changeName = activeChange.DirectoryName
	}

	currentPhase := resolveCurrentPhasePC(activeChange.Content)
	lastArtifact, walkWarning, err := inferLastCompletedArtifact(workspace, activeChange, currentPhase)
	if err != nil {
		return "", err
	}

	approvals := formatApprovalsPC(activeChange.Content)
	blockers := formatBlockersPC(activeChange.Content)
	nextRec := yamllite.ExtractFirstScalar(activeChange.Content, [][]string{{"next_recommended"}})
	nextAction := yamllite.FormatNextAction(nextRec, changeName)

	summary := renderSummaryPC(renderSummaryPCArgs{
		changeName:            changeName,
		currentPhase:          currentPhase,
		lastCompletedArtifact: lastArtifact,
		blockers:              blockers,
		approvals:             approvals,
		nextAction:            nextAction,
	})

	_, err = s.WriteSessionSummary(activeChange.DirectoryName, summary)
	return walkWarning, err
}

// ── last-artifact inference ────────────────────────────────────────────────────

func normalizePhase(v string) string {
	return strings.ToLower(strings.TrimSpace(strings.TrimPrefix(v, "sdd-")))
}

var routePhasesPC = map[string][]string{
	"lite":     {"proposal", "tasks", "apply", "verify", "archive"},
	"standard": {"proposal", "spec", "design", "tasks", "apply", "verify", "archive"},
}

// As in pre-compact.js, the first incomplete phase takes precedence over
// a stale declaration. Without progress on a known route, keep the declaration.
func resolveCurrentPhasePC(content string) string {
	route := normalizePhase(yamllite.ExtractFirstScalar(content, [][]string{{"route", "actual_route"}}))
	if phases := routePhasesPC[route]; phases != nil {
		statuses := phaseStatusesPC(content)
		if len(statuses) > 0 {
			for _, phase := range phases {
				switch cmp.Or(statuses[phase], statuses[phase+"s"]) {
				case "done", "completed", "success", "verified":
					continue
				default:
					return phase
				}
			}
		}
	}
	return yamllite.ExtractFirstScalar(content, [][]string{
		{"change", "current_phase"}, {"current_phase"}, {"phase"},
	})
}

var phaseHeaderPC = regexp.MustCompile(`^[\w-]+:$`)

func phaseStatusesPC(content string) map[string]string {
	statuses := make(map[string]string)
	lines, _ := yamllite.OpaqueScalarLines(content)
	inPhases, phase := false, ""
	for _, line := range lines {
		text, indent := yamllite.TrimSpace(line), lineIndentation(line)
		if !inPhases {
			inPhases = indent == 0 && text == "phases:"
			continue
		}
		if indent == 0 && text != "" {
			break
		}
		if indent == 2 && phaseHeaderPC.MatchString(text) {
			phase = normalizePhase(strings.TrimSuffix(text, ":"))
		}
		if phase != "" && indent == 4 {
			if key, value, ok := yamlKeyValue(text); ok && key == "status" && value != "" {
				statuses[phase] = normalizePhase(yamllite.ExtractFirstScalar(text, [][]string{{"status"}}))
			}
		}
	}
	return statuses
}

func toPortablePathPC(p string) string {
	return filepath.ToSlash(p)
}

func pathIsFilePC(p string) bool {
	info, err := os.Stat(p)
	return err == nil && info.Mode().IsRegular()
}

// collectSpecArtifactsPC walks changeDir/specs collecting spec.md files.
// Returns (candidates, warning) where warning is non-empty only when filepath.Walk
// encounters a GENUINE error inside an existing tree — not the expected benign case
// where specsRoot itself is absent or inaccessible.
//
// Missing or inaccessible specsRoot is treated as benign: it is the expected state
// for lite changes and standard changes before the spec phase. This mirrors the
// ENOENT/EACCES policy of readFilePermissive, so the "no specs/ yet" condition is
// never surfaced as a user-visible systemMessage.
func collectSpecArtifactsPC(changeDir string) ([]artifactCandidate, string) {
	specsRoot := filepath.Join(changeDir, "specs")

	// Guard: stat specsRoot before walking. An absent (ENOENT) or inaccessible
	// (EACCES) specsRoot is benign — mirror readFilePermissive's errno policy.
	// Only walk when specsRoot is confirmed present and accessible, so the
	// "no specs/ yet" steady state never triggers a user-visible warning.
	if _, err := os.Lstat(specsRoot); err != nil {
		if os.IsNotExist(err) || os.IsPermission(err) {
			return nil, "" // benign: absent/inaccessible root, no warning
		}
		// Non-benign stat error on specsRoot itself — surface it.
		return nil, fmt.Sprintf("PreCompact: artifact scan error at %s: %s", specsRoot, err.Error())
	}

	var out []artifactCandidate
	var walkWarning string

	_ = filepath.Walk(specsRoot, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			if walkWarning == "" {
				walkWarning = fmt.Sprintf("PreCompact: artifact scan error at %s: %s", path, err.Error())
			}
			return nil // non-fatal: continue walking
		}
		if !info.IsDir() && info.Name() == "spec.md" {
			// path is always a descendant of changeDir inside filepath.Walk.
			rel := toPortablePathPC(strings.TrimPrefix(path, changeDir+string(filepath.Separator)))
			out = append(out, artifactCandidate{rel, 3})
		}
		return nil
	})

	sort.Slice(out, func(i, j int) bool { return out[i].relativePath < out[j].relativePath })
	return out, walkWarning
}

// inferLastCompletedArtifact returns (lastArtifact, walkWarning, error).
// walkWarning is non-empty when collectSpecArtifactsPC encountered a Walk error;
// it is surfaced by the caller as a non-blocking systemMessage.
func inferLastCompletedArtifact(workspace string, activeChange *store.ActiveChange, phase string) (string, string, error) {
	// Check for explicit override.
	explicit := yamllite.ExtractFirstScalar(activeChange.Content, [][]string{
		{"runtime", "last_completed_artifact"},
		{"last_completed_artifact"},
	})
	if explicit != "" {
		return toPortablePathPC(explicit), "", nil
	}

	currentRank := phaseRanks[normalizePhase(phase)]
	if currentRank == 0 {
		currentRank = 1<<31 - 1 // infinity
	}

	specCandidates, walkWarning := collectSpecArtifactsPC(activeChange.ChangeDirectory)
	candidates := append(append([]artifactCandidate{}, artifactCandidates...), specCandidates...)

	var existing []artifactCandidate
	for _, c := range candidates {
		if c.rank < currentRank && pathIsFilePC(filepath.Join(activeChange.ChangeDirectory, filepath.FromSlash(c.relativePath))) {
			existing = append(existing, c)
		}
	}

	if len(existing) == 0 {
		return "None", walkWarning, nil
	}

	// Sort: highest rank first, then reverse-alpha.
	sort.Slice(existing, func(i, j int) bool {
		if existing[i].rank != existing[j].rank {
			return existing[i].rank > existing[j].rank
		}
		return existing[i].relativePath > existing[j].relativePath
	})

	best := existing[0]
	abs := filepath.Join(activeChange.ChangeDirectory, filepath.FromSlash(best.relativePath))
	rel, err := filepath.Rel(workspace, abs)
	if err != nil {
		return toPortablePathPC(abs), walkWarning, nil
	}
	return toPortablePathPC(rel), walkWarning, nil
}

// ── rendering ─────────────────────────────────────────────────────────────────

type renderSummaryPCArgs struct {
	changeName            string
	currentPhase          string
	lastCompletedArtifact string
	blockers              []string
	approvals             []string
	nextAction            string
}

func renderListPC(items []string) string {
	if len(items) == 0 {
		return "- None"
	}
	var sb strings.Builder
	for i, v := range items {
		if i > 0 {
			sb.WriteByte('\n')
		}
		sb.WriteString("- ")
		sb.WriteString(v)
	}
	return sb.String()
}

func renderSummaryPC(args renderSummaryPCArgs) string {
	phase := args.currentPhase
	if phase == "" {
		phase = "unknown"
	}
	parts := []string{
		"# Session Summary",
		"",
		"## Active change",
		"`" + args.changeName + "`",
		"",
		"## Current phase",
		"`" + phase + "`",
		"",
		"## Last completed artifact",
		"`" + args.lastCompletedArtifact + "`",
		"",
		"## Blocking decisions",
		renderListPC(args.blockers),
		"",
		"## Approvals",
		renderListPC(args.approvals),
		"",
		"## Next recommended action",
		args.nextAction,
		"",
	}
	return strings.Join(parts, "\n")
}

// formatBlockersPC mirrors formatBlockers in pre-compact.js.
func formatBlockersPC(content string) []string {
	for _, sectionName := range []string{"blocking_questions", "blockers"} {
		items := yamllite.ExtractListSection(content, sectionName)
		if len(items) > 0 {
			out := make([]string, len(items))
			for i, item := range items {
				fields := item.Fields
				out[i] = cmp.Or(item.Value, fields["question"], fields["message"], fields["reason"], fields["id"])
				if out[i] == "" && fields != nil {
					var buf strings.Builder
					encoder := json.NewEncoder(&buf)
					encoder.SetEscapeHTML(false)
					_ = encoder.Encode(fields)
					out[i] = strings.TrimSuffix(buf.String(), "\n")
				}
			}
			return out
		}
		// Scalar fallback.
		scalar := yamllite.ExtractFirstScalar(content, [][]string{{sectionName}})
		if scalar != "" && strings.ToLower(scalar) != "none" {
			return []string{scalar}
		}
	}
	return nil
}

// formatApprovalsPC mirrors formatApprovals in pre-compact.js.
func formatApprovalsPC(content string) []string {
	items := yamllite.ExtractListSection(content, "approvals")
	var out []string
	for _, item := range items {
		if item.Value != "" {
			out = append(out, item.Value)
		} else if item.Fields != nil {
			gate := item.Fields["gate"]
			if gate == "" {
				gate = item.Fields["id"]
			}
			if gate == "" {
				gate = "approval"
			}
			decision := item.Fields["decision"]
			if decision == "" {
				decision = item.Fields["status"]
			}
			if decision == "" {
				decision = "recorded"
			}
			out = append(out, gate+": "+decision)
		}
	}
	return out
}

// resolveCwd resolves the workspace from the input cwd field (or returns ".").
// It applies validatePath (absolute + no "..") then verifies the path is an
// existing directory via os.Stat.  Any failure falls back to ".".
func resolveCwd(cwd string) string {
	cleaned, ok := validatePath(cwd)
	if !ok {
		return "."
	}
	info, err := os.Stat(cleaned)
	if err != nil || !info.IsDir() {
		return "."
	}
	return cleaned
}

// continueWithError returns a {"continue":true,"systemMessage":"..."} payload.
func continueWithError(msg string) []byte {
	b, _ := json.Marshal(map[string]any{
		"continue":      true,
		"systemMessage": msg,
	})
	return b
}
