//go:build unix

package hooks

import "syscall"

// openNoFollow makes an open fail on a symbolic link instead of opening what
// it names.
const openNoFollow = syscall.O_NOFOLLOW
