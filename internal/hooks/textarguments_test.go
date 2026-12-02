// The shared cases of internal/testdata/text-arguments/, which the Node hook
// runs too (scripts/hooks/text-arguments.test.js), so both tell the same text
// a command line only carries from what it may run (E1.116).
package hooks_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/snakeblack/ospec-workflow/internal/hooks"
)

// textDecision is the guard's decision for a command on a clean tree of the
// given branch, the default one being main.
func textDecision(t *testing.T, tool, command, branch string) string {
	t.Helper()
	defer hooks.SetGitRunnerForTest(makeGuardStubRunner(map[string]interface{}{
		"symbolic-ref":   "origin/main",
		"--show-current": branch,
		"--porcelain":    "",
	}))()
	stdin, err := json.Marshal(map[string]interface{}{"tool_name": tool, "tool_input": map[string]string{"command": command}})
	if err != nil {
		t.Fatal(err)
	}
	out, code := runPreToolUse(t, stdin)
	if code != 0 {
		t.Fatalf("exit code = %d for %q", code, command)
	}
	if out.PermissionDecision == noDecision {
		return "allow"
	}
	return out.PermissionDecision
}

func textArgumentsEnv(t *testing.T, hostOS string) {
	t.Helper()
	for _, name := range []string{"DISABLE_AGENT_SHIELD", "DISABLE_GIT_COLLABORATION_GUARD", "OSPEC_TARGET", "OSPEC_CODEX_WRAPPER", "OSPEC_AUTO_SESSION"} {
		t.Setenv(name, "")
	}
	t.Setenv("DISABLE_TOKEN_ADVISOR", "true")
	t.Chdir(t.TempDir())
	t.Cleanup(hooks.SetHostOSForTest(hostOS))
}

func TestPreToolUse_TextArguments(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "testdata", "text-arguments", "cases.json"))
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct{ Why, Command, Decision string }
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) == 0 {
		t.Fatal("no shared cases")
	}
	textArgumentsEnv(t, "linux")
	for _, entry := range cases {
		if got := textDecision(t, "Bash", entry.Command, "fix/x"); got != entry.Decision {
			t.Errorf("%s: %q = %s, want %s", entry.Why, entry.Command, got, entry.Decision)
		}
	}
}

func TestPreToolUse_TextArgumentsNeedAPosixShell(t *testing.T) {
	command := `echo "git reset --hard"`
	for _, tc := range []struct{ hostOS, tool, want string }{
		{"linux", "Bash", "allow"},
		{"linux", "bash", "allow"},
		{"linux", "Shell", "allow"},
		{"linux", "run_command", "allow"},
		{"windows", "Bash", "ask"},
		{"windows", "run_command", "ask"},
		{"linux", "PowerShell", "ask"},
		{"linux", "run_in_terminal", "ask"},
		{"linux", "mcp__remote__run_command", "ask"},
		{"linux", "mcp__remote__bash", "ask"},
		{"linux", "unknownTool", "ask"},
		{"linux", "", "ask"},
	} {
		t.Run(tc.hostOS+" "+tc.tool, func(t *testing.T) {
			textArgumentsEnv(t, tc.hostOS)
			if got := textDecision(t, tc.tool, command, "fix/x"); got != tc.want {
				t.Errorf("decision = %s, want %s", got, tc.want)
			}
		})
	}
}

func TestPreToolUse_AMentionOfGitCommitIsNoCommit(t *testing.T) {
	textArgumentsEnv(t, "linux")
	for command, want := range map[string]string{
		`echo "luego haz git commit"`: "allow",
		`OSPEC=/opt/ospec/bin/ospec; $OSPEC record gate --answer "haz git commit"`: "allow",
		"gh issue create --body-file - <<'EOF'\ngit commit\nEOF":                   "allow",
		`git commit -m "x"`:         "ask",
		`bash -c 'git commit -m x'`: "ask",
		`echo "git commit" | sh`:    "ask",
	} {
		if got := textDecision(t, "Bash", command, "main"); got != want {
			t.Errorf("%q = %s, want %s", command, got, want)
		}
	}
}

func TestPreToolUse_AnyNumberOfScriptsKeepsTheDeny(t *testing.T) {
	textArgumentsEnv(t, "linux")
	if got := textDecision(t, "Bash", strings.Repeat("sh -c x; ", 150000)+"git push --force", "fix/x"); got != "deny" {
		t.Errorf("decision = %s, want deny", got)
	}
}

func TestWithoutTextArguments_StaysLinear(t *testing.T) {
	const n = 20000
	for _, command := range []string{
		strings.Repeat(`echo "a" `, n),
		strings.Repeat("echo 'a", n),
		strings.Repeat(`echo "\`, n),
		strings.Repeat("echo ${A} ", n),
		"echo " + strings.Repeat("${", n),
		`echo "` + strings.Repeat("$A", n) + `"`,
		"echo $" + strings.Repeat("A", n) + "[",
		"git commit -m \"$(cat <<'E'\n" + strings.Repeat("(", n) + strings.Repeat("\n", n) + "E\n)\"",
		strings.Repeat("A=/x/ospec; $A record; ", n),
		strings.Repeat("git commit -m \"$(cat <<'E'\nx\nE\n)\" ", n),
		strings.Repeat("git commit -F - <<'E'\nx\nE\n", n),
		strings.Repeat("cat <<'E' ", n) + "\n" + strings.Repeat("x\n", n),
		strings.Repeat("x | cat ", n),
		strings.Repeat("1>&2 ", n),
		strings.Repeat("git -C a ", n),
		strings.Repeat("# ' \n", n),
		strings.Repeat("A=/x && ", n),
		"cat <<E\n" + strings.Repeat("$A ", n) + "\nE",
	} {
		started := time.Now()
		hooks.WithoutTextArgumentsForTest(command)
		if elapsed := time.Since(started); elapsed > 5*time.Second {
			t.Errorf("slow (%s): %.40s", elapsed, command)
		}
	}
}
