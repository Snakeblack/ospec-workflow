//go:build !windows

package hooks

import "os/exec"

func hideCommandWindow(cmd *exec.Cmd) {}
