// The request file of an automatic run is never opened through a link
// (REQ-hooks-035), as the Node hook does with O_NOFOLLOW: inotify reports each
// open of the link's target.
package hooks_test

import (
	"os"
	"path/filepath"
	"syscall"
	"testing"

	"github.com/snakeblack/ospec-workflow/internal/hooks"
)

func TestPreToolUse_AutoRunRequestLinkNeverOpened(t *testing.T) {
	base := t.TempDir()
	session := filepath.Join(base, "run")
	if err := os.Mkdir(session, 0o755); err != nil {
		t.Fatal(err)
	}
	requests := filepath.Join(session, "permission-requests.jsonl")
	if err := os.WriteFile(requests, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(base, "outside.txt")
	if err := os.WriteFile(target, []byte("keep\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	watch, err := syscall.InotifyInit1(syscall.IN_NONBLOCK | syscall.IN_CLOEXEC)
	if err != nil {
		t.Fatal(err)
	}
	defer syscall.Close(watch)
	if _, err := syscall.InotifyAddWatch(watch, target, syscall.IN_OPEN); err != nil {
		t.Fatal(err)
	}
	t.Chdir(base)
	for _, key := range []string{"DISABLE_TOKEN_ADVISOR", "DISABLE_GIT_COLLABORATION_GUARD", "DISABLE_SPEC_DRIFT_GUARD"} {
		t.Setenv(key, "true")
	}
	t.Setenv("OSPEC_TARGET", "")
	t.Setenv("OSPEC_AUTO_ALLOW", "")
	t.Setenv("OSPEC_AUTO_SESSION", session)
	defer hooks.SetBeforeAutoRequestOpenForTest(func(file string) {
		_ = os.Remove(file)
		_ = os.Symlink(target, file)
	})()
	got, _ := runPreToolUse(t, []byte(`{"tool_name":"Bash","tool_input":{"command":"npm install"}}`))
	if got.PermissionDecision != "deny" {
		t.Fatalf("decision %q, want deny", got.PermissionDecision)
	}
	events := make([]byte, 4096)
	if n, err := syscall.Read(watch, events); err != syscall.EAGAIN {
		t.Fatalf("the hook opened the target of the link swapped in (%d bytes of events, %v)", n, err)
	}
}
