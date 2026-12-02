//go:build !unix

package hooks

// openNoFollow: the system has no such flag, so only the opened file is
// checked.
const openNoFollow = 0
