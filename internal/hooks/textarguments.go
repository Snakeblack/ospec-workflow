package hooks

import (
	"regexp"
	"runtime"
	"sort"
	"strings"
)

// The text a command line only carries (E1.116, REQ-hooks-036): the quoted
// arguments and the quoted heredocs of a closed list of commands that never
// run them, such as a prompt, a message or a search pattern. It fails closed
// (ADR 0008): everything it accepts is a closed list, and a line with anything
// else (another command, expansion or variable) stays as written, because it
// may run a text of the line or change what a listed command does with it.
// Mirrors scripts/hooks/lib/text-arguments.js; internal/testdata/text-arguments/
// holds the shared cases. It reads bytes: every character it looks for is ASCII.

// textKind says where the output of a listed command may go.
type textKind int

const (
	// `echo` and `printf` print their text: neither to a pipe nor to a file.
	textPrinted textKind = iota
	// grep, rg, git, gh and ospec may print it: not to a file.
	textPrintable
	// An agent answers with its own text.
	textKept
	// A command that carries no text but may share its line: it neither
	// changes the shell nor runs a text or a file.
	textCompanion
	textReserved
)

var (
	textDocPath        = regexp.MustCompile(`(?i)^[\w./-]+\.(?:md|mdx|rst|txt)$`)
	textDialogPattern  = regexp.MustCompile(`(?i)^--source(?:=|[ \t]+)(?:user-dialog|"user-dialog"|'user-dialog')(?:[^\w-]|$)`)
	textDialogCitation = regexp.MustCompile(`(?i)--source["']?(?:=|(?:[ \t]|\\\r?\n)+)["']?user-dialog\b`)
	// The only programs a pipe of the line may feed: none runs what it reads.
	textPipeReaders = shellSet("cat", "head", "tail", "wc", "cut", "tr", "grep", "jq")
	textCompanions  = shellSet("cat", "head", "tail", "wc", "cut", "tr", "grep", "jq", "cd", "ls", "mkdir", "pwd", "sleep", "true")
	// The git commands that may share the line, and those that carry text.
	textGitCompanions = shellSet("add", "branch", "diff", "fetch", "log", "pull", "push", "remote", "rev-parse", "show", "status", "switch")
	textGitCommands   = shellSet("commit", "merge", "tag", "notes")
	textGhCommands    = shellSet("issue", "pr", "release")
	// What gh may do with them: none writes a file (`release download`, `pr
	// checkout`).
	textGhActions = shellSet("close", "comment", "create", "edit", "list", "merge", "ready", "reopen", "review", "status", "view")
	// Neither `check` nor `run`, which run commands, nor `auto`, whose agents
	// write files, nor one that writes a file the line names (`snapshot --out`,
	// `foundation --map`).
	textOspecCommands = shellSet("abandon", "close", "next", "record", "review", "signals", "status")
	// The commands that may follow the prompt of an agent: none runs a file the
	// agent may write, or reads it as its configuration, as ospec, git, gh or
	// another agent may.
	textAfterAgent = shellSet("cat", "head", "tail", "wc", "cut", "tr", "grep", "jq", "cd", "ls", "mkdir", "pwd", "sleep", "true", "echo", "printf", "rg")
	// The agents whose prompt follows one of these options, or their command.
	textPromptAgents   = shellSet("agy", "claude", "copilot", "cursor-agent")
	textPromptOptions  = shellSet("-p", "--print", "--prompt")
	textPromptCommands = map[string]string{"codex": "exec", "opencode": "run"}
	// The options grep, rg and git grep may take: another may name a program
	// they run (`git grep -O`, `rg --pre`, and `--filter` when grep is ugrep).
	textSearchOptionRe = regexp.MustCompile(`(?s)^-(?:[A-NP-Za-z0-9]+|-(?:(?:color|count|exclude|exclude-dir|files-with-matches|fixed-strings|glob|heading|hidden|ignore-case|include|line-number|max-count|no-heading|only-matching|regexp|type|word-regexp)(?:=.*)?)?)$`)
	// Those of a git companion: another may run a program or write a file
	// (`--upload-pack`, `--receive-pack`, `--exec`, `--output`).
	textGitOptionRe = regexp.MustCompile(`(?s)^-(?:[A-NP-Za-z0-9]+|-(?:(?:abbrev-ref|all|branch|cached|decorate|delete|ff-only|format|graph|name-only|name-status|numstat|oneline|porcelain|pretty|prune|quiet|set-upstream|short|shortstat|show-current|show-toplevel|staged|stat|tags|verbose)(?:=.*)?)?)$`)
	// Those of an agent beside its prompt: another may read a configuration,
	// whose commands the agent runs (`--mcp-config`, `--settings`, `-c`).
	textAgentOptionRe = regexp.MustCompile(`(?s)^-(?:-(?:format|json|max-budget-usd|max-turns|mode|model|output-format|permission-mode|verbose)(?:=.*)?)?$`)
	// zsh runs a subscript in the argument of `%n`.
	textPrintfFormatRe = regexp.MustCompile(`^(?:[^%]|%[s%])*$`)

	textRedirectionRe = regexp.MustCompile(`^(?:<<<|<<-?|<>|<&|<|>>?&?\|?)`)
	textParameterRe   = regexp.MustCompile(`^\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\}|\?)`)
	textCatHeredocRe  = regexp.MustCompile("^\\$\\([ \t]*cat[ \t]+<<[ \t]*(?:'(\\w+)'|\"(\\w+)\"|\\\\(\\w+))[ \t]*\n")
	textCatEndRe      = regexp.MustCompile("^[ \t\n]*\\)")
	textNameRe        = regexp.MustCompile(`^([A-Za-z_]\w*)=`)
	// The only variables a line may assign: none changes what a listed command
	// runs.
	textOwnNameRe = regexp.MustCompile(`^(?:[A-Z]{1,2}|OSPEC)$`)
	// A value that stays one word when its variable expands without quotes.
	textPlainValueRe = regexp.MustCompile(`^[\w./~@%+:,-]+$`)
	textVariableRe   = regexp.MustCompile(`^(?:\$(\w+)|\$\{(\w+)\}|"\$(\w+)"|"\$\{(\w+)\}")$`)
	textDigitsRe     = regexp.MustCompile(`^\d+$`)
	textDescriptorRe = regexp.MustCompile(`^(?:\d+|-)$`)
	textDelimiterRe  = regexp.MustCompile(`^\w+$`)
	textDurationRe   = regexp.MustCompile(`^\d+(?:\.\d+)?[smhd]?$`)
	textGluedRe      = regexp.MustCompile(`^--(?:print|prompt)=`)
	textNamesRe      = regexp.MustCompile(`\w+`)
	textEscapableRe  = regexp.MustCompile("^[!-/:-@[-`{-~ \t]$")
)

// lineWord is a word of a command line.
type lineWord struct {
	start, end int
	// The word without its quotes, and how much of it precedes its first quote
	// or escape (-1 without any).
	value    []byte
	unquoted int
	// No expansion nor glob.
	plain bool
	// The shell keeps it one word that starts as its value does.
	fixed bool
	// The span of each quoted text in it.
	texts [][2]int
}

type lineHeredoc struct {
	delimiter         string
	stripTabs, quoted bool
	start, end        int
}

// lineSegment is a simple command; a redirection's target is no word.
type lineSegment struct {
	words             []*lineWord
	heredocs          []*lineHeredoc
	piped, redirected bool
	output, doc       bool
	end               string
}

func byteAt(text string, at int) byte {
	if at < 0 || at >= len(text) {
		return 0
	}
	return text[at]
}

// textHeredocBody returns where the body of a heredoc that starts at start
// ends, and the index after its delimiter's line; false without the delimiter.
func textHeredocBody(text string, start int, delimiter string, stripTabs bool) (int, int, bool) {
	for at := start; at <= len(text); {
		newline := strings.IndexByte(text[at:], '\n')
		end := len(text)
		if newline >= 0 {
			end = at + newline
		}
		line := text[at:end]
		if stripTabs {
			line = strings.TrimLeft(line, "\t")
		}
		if line == delimiter {
			next := end
			if newline >= 0 {
				next = end + 1
			}
			return max(start, at-1), next, true
		}
		if newline < 0 {
			return 0, 0, false
		}
		at = end + 1
	}
	return 0, 0, false
}

// textParameterEnd returns the index after the `$NAME`, `${NAME}` or `$?` at
// `at`, or -1 for any other expansion: it may run a command, keep a text or
// replay the last argument (`$_`). A subscript may split a quoted word in zsh,
// and a joined line may hide one.
func textParameterEnd(text string, at int) int {
	found := textParameterRe.FindStringSubmatch(text[at:])
	if found == nil || found[1]+found[2] == "_" {
		return -1
	}
	end := at + len(found[0])
	if byteAt(text, end) == '[' || strings.HasPrefix(text[end:], "\\\n") {
		return -1
	}
	return end
}

// isPlainBody is true when the body of a heredoc without quotes holds only
// known expansions and no joined line, not even with its delimiter's.
func isPlainBody(text string, start, end int) bool {
	if strings.Contains(text[start:end], "\\\n") {
		return false
	}
	for i := start; i < end; {
		switch text[i] {
		case '`':
			return false
		case '$':
			if i = textParameterEnd(text, i); i < 0 {
				return false
			}
		case '\\':
			i += 2
		default:
			i++
		}
	}
	return true
}

// textCatHeredoc reads the `$(cat <<'EOF' … EOF)` at `at`, whose body is only
// text: its value and end, -1 when it does not close; false for anything else.
// bash also closes the body at a line that starts with its delimiter and, in
// 3.2, the substitution at a parenthesis without its pair.
func textCatHeredoc(text string, at int) (int, string, bool) {
	opening := textCatHeredocRe.FindStringSubmatch(text[at:])
	if opening == nil {
		return 0, "", false
	}
	start := at + len(opening[0])
	delimiter := opening[1] + opening[2] + opening[3]
	end, next, ok := textHeredocBody(text, start, delimiter, false)
	if !ok || strings.Contains("\n"+text[start:end], "\n"+delimiter) {
		return -1, "", true
	}
	closing := textCatEndRe.FindString(text[next:])
	if closing == "" {
		return -1, "", true
	}
	value := strings.TrimRight(text[start:end], "\n")
	depth := 0
	for i := 0; i < len(value) && depth >= 0; i++ {
		switch value[i] {
		case '(':
			depth++
		case ')':
			depth--
		}
	}
	if depth != 0 {
		return -1, "", true
	}
	return next + len(closing), value, true
}

// textQuoted is a double-quoted string: its end and value, whether it is
// plain, and whether it starts with its own text.
type textQuoted struct {
	end            int
	value          []byte
	plain, literal bool
}

// textDoubleQuoted reads the double-quoted string whose text starts at start;
// nil when something in it may run or it does not close.
func textDoubleQuoted(text string, start int) *textQuoted {
	found := &textQuoted{plain: true, literal: true}
	for i := start; i < len(text); {
		next := byteAt(text, i+1)
		switch ch := text[i]; {
		case ch == '"':
			found.end = i
			return found
		case ch == '`':
			return nil
		case ch == '\\':
			if i+1 >= len(text) {
				return nil
			}
			if next != '\n' {
				if strings.IndexByte("$`\"\\", next) < 0 {
					found.value = append(found.value, ch)
				}
				found.value = append(found.value, next)
			}
			i += 2
		case ch == '$' && (next == '"' || next == '|' || next == ')'):
			// It expands nothing: the end of a pattern (`"^a$|b$"`).
			found.value = append(found.value, ch)
			i++
		case ch == '$':
			end, value, heredoc := textCatHeredoc(text, i)
			if !heredoc {
				end = textParameterEnd(text, i)
			}
			if end < 0 {
				return nil
			}
			if !heredoc {
				found.literal = found.literal && len(found.value) > 0
				value = text[i:end]
			}
			found.plain = false
			found.value = append(found.value, value...)
			i = end
		default:
			found.value = append(found.value, ch)
			i++
		}
	}
	return nil
}

// textWritesFile is true when a redirection may write a file: not to /dev/null
// nor, with `>&`, another descriptor (zsh reads `>>&1` and `>&1-` as files).
func textWritesFile(operator, target string) bool {
	if strings.HasPrefix(operator, "<") && operator != "<>" {
		return false
	}
	return target != "/dev/null" && !(operator == ">&" && textDescriptorRe.MatchString(target))
}

// lineReader builds the simple commands of a line.
type lineReader struct {
	text        string
	segments    []*lineSegment
	segment     *lineSegment
	pending     []*lineHeredoc
	word        *lineWord
	redirection string
	writesFile  bool
}

func (r *lineReader) open(at int) *lineWord {
	if r.word == nil {
		r.word = &lineWord{start: at, end: at, unquoted: -1, plain: true, fixed: true}
	}
	return r.word
}

func (r *lineReader) quote(at int) *lineWord {
	word := r.open(at)
	if word.unquoted < 0 {
		word.unquoted = len(word.value)
	}
	return word
}

// quoted adds a quoted text at [start, end); a line break in one before the
// body of a heredoc is read differently by each shell.
func (r *lineReader) quoted(start, end int) bool {
	if len(r.pending) > 0 && strings.Contains(r.text[start:end], "\n") {
		return false
	}
	r.word.texts = append(r.word.texts, [2]int{start, end})
	return true
}

func (r *lineReader) closeWord(at int) bool {
	done := r.word
	if done == nil {
		return true
	}
	done.end = at
	r.word = nil
	value := string(done.value)
	if r.redirection == "" {
		r.segment.words = append(r.segment.words, done)
		return true
	}
	operator := r.redirection
	r.redirection = ""
	r.segment.redirected = true
	if operator == "<<" || operator == "<<-" {
		heredoc := &lineHeredoc{delimiter: value, stripTabs: operator == "<<-", quoted: done.unquoted >= 0}
		r.segment.heredocs = append(r.segment.heredocs, heredoc)
		r.pending = append(r.pending, heredoc)
		return textDelimiterRe.MatchString(value)
	}
	r.segment.doc = !r.segment.output && (operator == ">" || operator == ">>") && done.plain && textDocPath.MatchString(value)
	r.segment.output = true
	r.writesFile = r.writesFile || textWritesFile(operator, value)
	return true
}

func (r *lineReader) closeSegment(at int, operator string) bool {
	if !r.closeWord(at) || r.redirection != "" {
		return false
	}
	piped := operator == "|" || operator == "|&"
	if len(r.segment.words) > 0 || r.segment.redirected {
		r.segment.end = operator
		r.segments = append(r.segments, r.segment)
		r.segment = &lineSegment{piped: piped}
	} else if piped {
		r.segment.piped = true
	}
	return true
}

// readCommandLine returns the simple commands of a line and whether any of it
// may write a file; false when the reader is not sure about the line.
func readCommandLine(text string) ([]*lineSegment, bool, bool) {
	r := &lineReader{text: text, segment: &lineSegment{}}
	for i := 0; i < len(text); {
		ch := text[i]
		next := byteAt(text, i+1)
		switch {
		case ch == '\\' && next == '\n':
			// Inside a word or an operator, each shell joins the lines
			// differently.
			if before := byteAt(text, i-1); r.word != nil || (before != ' ' && before != '\t') {
				return nil, false, false
			}
			i += 2
		case ch == '\\':
			// In fish an escaped letter or digit may be another character.
			if !textEscapableRe.MatchString(string(rune(next))) {
				return nil, false, false
			}
			word := r.quote(i)
			word.value = append(word.value, next)
			i += 2
		case ch == '\'':
			length := strings.IndexByte(text[i+1:], '\'')
			end := i + 1 + length
			// In fish a backslash escapes this quote.
			if length < 0 || text[end-1] == '\\' {
				return nil, false, false
			}
			word := r.quote(i)
			word.value = append(word.value, text[i+1:end]...)
			if !r.quoted(i+1, end) {
				return nil, false, false
			}
			i = end + 1
		case ch == '"':
			found := textDoubleQuoted(text, i+1)
			if found == nil {
				return nil, false, false
			}
			word := r.quote(i)
			word.fixed = word.fixed && (len(word.value) > 0 || found.literal)
			word.value = append(word.value, found.value...)
			word.plain = word.plain && found.plain
			if !r.quoted(i+1, found.end) {
				return nil, false, false
			}
			i = found.end + 1
		case ch == '$':
			end := textParameterEnd(text, i)
			if end < 0 {
				return nil, false, false
			}
			word := r.open(i)
			word.value = append(word.value, text[i:end]...)
			word.plain = false
			word.fixed = false
			i = end
		case ch == '`' || ch == '(' || ch == ')' || (ch == '&' && next == '>'):
			// A substitution, a subshell, a function, an array or a case pattern;
			// dash reads `&>` as the end of a command and a redirection.
			return nil, false, false
		case ch == '#' && r.word == nil:
			length := strings.IndexByte(text[i:], '\n')
			if length < 0 {
				length = len(text) - i
			}
			i += length
		case ch == ' ' || ch == '\t':
			if !r.closeWord(i) {
				return nil, false, false
			}
			i++
		case ch == '\n':
			if !r.closeSegment(i, "\n") {
				return nil, false, false
			}
			i++
			for _, heredoc := range r.pending {
				end, after, ok := textHeredocBody(text, i, heredoc.delimiter, heredoc.stripTabs)
				if !ok || (!heredoc.quoted && !isPlainBody(text, i, after)) {
					return nil, false, false
				}
				heredoc.start, heredoc.end = i, end
				i = after
			}
			r.pending = nil
		case ch == '<' || ch == '>':
			// A digit right before it is its descriptor; zsh reads two as a word.
			if r.word != nil && r.word.unquoted < 0 && textDigitsRe.Match(r.word.value) {
				if len(r.word.value) > 1 || r.redirection != "" {
					return nil, false, false
				}
				r.word = nil
			}
			if !r.closeWord(i) || r.redirection != "" {
				return nil, false, false
			}
			r.redirection = textRedirectionRe.FindString(text[i:])
			i += len(r.redirection)
			// zsh reads `>! file` as one redirection.
			if byteAt(text, i) == '!' {
				return nil, false, false
			}
		case ch == ';' || ch == '&' || ch == '|':
			operator := text[i : i+1]
			if next == ch || (ch == '|' && next == '&') {
				operator = text[i : i+2]
			}
			// In fish a `&` between two characters of a word is one more of them.
			if operator == "&" && r.word != nil && i+1 < len(text) && strings.IndexByte(" \t\n", next) < 0 {
				return nil, false, false
			}
			if !r.closeSegment(i, operator) {
				return nil, false, false
			}
			i += len(operator)
		case ch < '!' || ch > '~':
			// It may be a blank in some shell or system; fish splits at a
			// carriage return.
			return nil, false, false
		default:
			word := r.open(i)
			word.value = append(word.value, ch)
			// What may make a word several, unquoted.
			if strings.IndexByte("*?[{", ch) >= 0 {
				word.plain = false
				word.fixed = false
			}
			i++
		}
	}
	if !r.closeSegment(len(text), "") || len(r.pending) > 0 {
		return nil, false, false
	}
	return r.segments, r.writesFile, true
}

// writtenNames counts how often each name of the line appears other than to
// be read (`$NAME`, `${NAME}`).
func writtenNames(text string) map[string]int {
	counts := map[string]int{}
	for _, at := range textNamesRe.FindAllStringIndex(text, -1) {
		before := byteAt(text, at[0]-1)
		if before == '$' || (before == '{' && byteAt(text, at[0]-2) == '$' && byteAt(text, at[1]) == '}') {
			continue
		}
		counts[text[at[0]:at[1]]]++
	}
	return counts
}

func lineBaseName(value string) string {
	return value[strings.LastIndexByte(value, '/')+1:]
}

// isFixed is true when a word is an option only if its value is, and then
// that one.
func (w *lineWord) isFixed() bool {
	return w.fixed && (w.plain || !w.isOption())
}

func (w *lineWord) isOption() bool {
	return len(w.value) > 0 && w.value[0] == '-'
}

// areKnown is true when every word is fixed and, if it is an option, one of
// options.
func areKnown(words []*lineWord, options *regexp.Regexp) bool {
	for _, word := range words {
		if !word.isFixed() || (word.isOption() && !options.Match(word.value)) {
			return false
		}
	}
	return true
}

// searchWords returns the words of a search (grep, rg or git grep); false when
// one may be another option.
func searchWords(words []*lineWord) ([]*lineWord, textKind, bool) {
	for i, word := range words {
		if !word.isFixed() {
			return nil, 0, false
		}
		if !word.isOption() || textSearchOptionRe.Match(word.value) {
			continue
		}
		if i > 0 && textDialogPattern.Match(word.value) {
			switch string(words[i-1].value) {
			case "--", "-e", "--regexp":
				continue
			}
		}
		return nil, 0, false
	}
	return words, textPrintable, true
}

// textWords returns the words of a listed command that hold its text, and
// where its output may go; false for any other command. resolve gives the
// value of a word, or false; with skippable, also of a variable whose
// assignment may not run.
func textWords(words []*lineWord, resolve func(word *lineWord, skippable bool) (string, bool)) ([]*lineWord, textKind, bool) {
	if len(words) > 1 && words[0].plain && string(words[0].value) == "timeout" && textDurationRe.Match(words[1].value) {
		words = words[2:]
	}
	if len(words) == 0 {
		return nil, 0, false
	}
	program, ok := resolve(words[0], false)
	if !ok {
		return nil, 0, false
	}
	rest := words[1:]
	command := ""
	if len(rest) > 0 && rest[0].plain {
		command = string(rest[0].value)
	}

	// Without its script, node takes the ospec command as a file and runs no
	// text.
	script := ""
	if program == "node" && len(rest) > 0 {
		script, _ = resolve(rest[0], true)
	}
	if ospecScript := lineBaseName(script) == "ospec.js"; ospecScript || lineBaseName(program) == "ospec" {
		args := rest
		if ospecScript {
			args = rest[1:]
		}
		// The shell removes quotes before passing the option to ospec.
		for i, word := range args {
			value := string(word.value)
			if strings.EqualFold(value, "--source="+"user-dialog") {
				return args[i : i+1], textReserved, true
			}
			if strings.EqualFold(value, "--source") && i+1 < len(args) && strings.EqualFold(string(args[i+1].value), "user-dialog") {
				return args[i : i+2], textReserved, true
			}
		}
		// Its command comes first, or `run` might follow an option.
		if len(args) == 0 || !args[0].plain || !textOspecCommands[string(args[0].value)] {
			return nil, 0, false
		}
		return args[1:], textPrintable, true
	}
	switch {
	case program == "echo":
		return rest, textPrinted, true
	case program == "printf":
		// Its first word is a literal format, not `-v`, which stores the text.
		literal := len(rest) > 0 && rest[0].plain && !rest[0].isOption()
		return rest, textPrinted, literal && textPrintfFormatRe.Match(rest[0].value)
	case program == "grep" || program == "rg":
		return searchWords(rest)
	case program == "gh":
		if !textGhCommands[command] || len(rest) < 2 || !rest[1].plain || !textGhActions[string(rest[1].value)] {
			return nil, 0, false
		}
		return rest[2:], textPrintable, true
	case program == "git":
		return gitTextWords(rest, resolve)
	case textCompanions[program]:
		return nil, textCompanion, true
	case len(rest) == 0:
		return nil, 0, false
	}
	// The prompt of an agent, right after its option or command, which come
	// first.
	if !rest[0].isFixed() || !areKnown(rest[1:], textAgentOptionRe) {
		return nil, 0, false
	}
	first := string(rest[0].value)
	if textPromptAgents[program] && textGluedRe.MatchString(first) {
		return rest[:1], textKept, true
	}
	opens := textPromptOptions[first]
	if !textPromptAgents[program] {
		opens = textPromptCommands[program] == first && first != ""
	}
	if opens && len(rest) > 1 && !rest[1].isOption() {
		return rest[1:2], textKept, true
	}
	return nil, textKept, opens
}

func gitTextWords(rest []*lineWord, resolve func(word *lineWord, skippable bool) (string, bool)) ([]*lineWord, textKind, bool) {
	at := 0
	for at < len(rest) {
		option := string(rest[at].value)
		if option == "--no-pager" {
			at++
			continue
		}
		if option != "-C" || at+1 >= len(rest) {
			break
		}
		if _, known := resolve(rest[at+1], false); !known {
			break
		}
		at += 2
	}
	if at >= len(rest) || !rest[at].plain {
		return nil, 0, false
	}
	sub, words := string(rest[at].value), rest[at+1:]
	if textGitCompanions[sub] {
		return nil, textCompanion, areKnown(words, textGitOptionRe)
	}
	if sub == "grep" {
		return searchWords(words)
	}
	return words, textPrintable, textGitCommands[sub]
}

// assignedNames returns the name each word assigns, or nil when a word is no
// assignment.
func assignedNames(words []*lineWord) []string {
	names := make([]string, 0, len(words))
	for _, word := range words {
		found := textNameRe.FindSubmatch(word.value)
		if found == nil || (word.unquoted >= 0 && word.unquoted < len(found[0])) {
			return nil
		}
		names = append(names, string(found[1]))
	}
	return names
}

var (
	diagnosticVariable   = regexp.MustCompile(`^"\$([A-Z]{1,2}|OSPEC)(/bin/(?:ospec|node))?"$`)
	diagnosticAssignment = regexp.MustCompile(`^([A-Z]{1,2}|OSPEC)=`)
	diagnosticLiteral    = regexp.MustCompile(`^('[^']*'|"[^"]*")$`)
	diagnosticRange      = regexp.MustCompile(`^\d+(,\d+)?p$`)
	diagnosticShutdown   = regexp.MustCompile(`\b[sS][hH][uU][tT][dD][oO][wW][nN]\b`)
)

// E1.207. Keep this fallback separate from general companions: sed and
// node can both execute code. Only the literal decision loses the mention.
func diagnosticDecision(text string, segments []*lineSegment) string {
	if !strings.Contains(text, "--decision") {
		return text
	}
	bindings := map[string]string{}
	raw := func(w *lineWord) string { return text[w.start:w.end] }
	resolve := func(w *lineWord) string {
		if w.plain {
			return string(w.value)
		}
		match := diagnosticVariable.FindStringSubmatch(raw(w))
		if match == nil || bindings[match[1]] == "" {
			return ""
		}
		return bindings[match[1]] + match[2]
	}
	var decision *lineWord
	for _, s := range segments {
		if s.redirected || s.piped || (s.end != "" && s.end != ";" && s.end != "\n") {
			return text
		}
		first, args := s.words[0], s.words[1:]
		if assignment := diagnosticAssignment.FindStringSubmatch(raw(first)); decision == nil && assignment != nil && len(args) == 0 {
			name := assignment[1]
			if bindings[name] != "" {
				return text
			}
			word := *first
			word.start += len(name) + 1
			word.value = word.value[len(name)+1:]
			value := resolve(&word)
			if !textPlainValueRe.MatchString(value) {
				return text
			}
			bindings[name] = value
			continue
		}
		if assignedNames(s.words[:1]) != nil {
			return text
		}
		program := resolve(first)
		if program == "" {
			return text
		}
		if decision == nil {
			if lineBaseName(program) != "ospec" || len(args) == 0 || raw(args[0]) != "signals" {
				return text
			}
			for i := 1; i < len(args); i += 2 {
				if i+1 >= len(args) {
					return text
				}
				flag, value := raw(args[i]), args[i+1]
				if flag == "--decision" && decision == nil && value.plain && diagnosticLiteral.MatchString(raw(value)) {
					decision = value
				} else if (flag != "--change" && flag != "--path") || !textPlainValueRe.MatchString(resolve(value)) {
					return text
				}
			}
			if decision == nil {
				return text
			}
			continue
		}
		for _, arg := range args {
			if !arg.plain {
				return text
			}
		}
		if program == "sed" && len(args) == 3 && string(args[0].value) == "-n" && diagnosticRange.Match(args[1].value) && !strings.HasPrefix(string(args[2].value), "-") {
			continue
		}
		if program == "rg" && areKnown(args, textSearchOptionRe) {
			continue
		}
		if lineBaseName(program) == "node" && len(args) == 2 && string(args[0].value) == "-p" && string(args[1].value) == "process.execPath" {
			continue
		}
		return text
	}
	if decision == nil {
		return text
	}
	return text[:decision.start] + diagnosticShutdown.ReplaceAllString(raw(decision), "_") + text[decision.end:]
}

func withSource(text string, words []*lineWord) string {
	source := string(words[0].value)
	if len(words) == 2 {
		source += " " + string(words[1].value)
	}
	return text + "\n" + source
}

// Only the source citation is inert in a standalone literal doc write.
// Keep every other rule active, including those for environment marks.
func docCitations(text string, segment *lineSegment, kind textKind, words []*lineWord) [][2]int {
	for _, word := range segment.words {
		if !word.plain {
			return nil
		}
	}
	var spans [][2]int
	add := func(start, end int) {
		for _, match := range textDialogCitation.FindAllStringIndex(text[start:end], -1) {
			spans = append(spans, [2]int{start + match[0], start + match[1]})
		}
	}
	docs := segment.heredocs
	if kind == textPrinted && len(docs) == 0 && len(words) > 0 {
		// A citation may span two separately quoted literal arguments.
		add(words[0].start, words[len(words)-1].end)
	} else if len(segment.words) == 1 && string(segment.words[0].value) == "cat" && len(docs) == 1 && docs[0].quoted {
		add(docs[0].start, docs[0].end)
	}
	return spans
}

// withoutTextArguments returns a command line with each text it only carries
// replaced by `_`, or as written when the reader is not sure about it, one of
// its pipes feeds a program outside textPipeReaders, or it holds a command
// outside the lists or an assignment of another name than textOwnNameRe.
func withoutTextArguments(text string) string {
	segments, writesFile, ok := readCommandLine(text)
	if !ok {
		return text
	}
	// Redirections split the raw spelling. Inspect literal arguments before
	// an unrelated command can force the fallback to the original text.
	for _, segment := range segments {
		if segment.redirected {
			words, kind, _ := textWords(segment.words, func(w *lineWord, _ bool) (string, bool) { return string(w.value), w.plain })
			if kind == textReserved {
				return withSource(text, words)
			}
		}
	}
	pipes := false
	for _, segment := range segments {
		if !segment.piped {
			continue
		}
		pipes = true
		if len(segment.words) == 0 || !segment.words[0].plain || !textPipeReaders[string(segment.words[0].value)] {
			return text
		}
	}

	// A variable assigned with a literal before its use, whose name appears
	// nowhere else but to read it. After `&&` or `||` its assignment may not
	// run, and then, without quotes, the variable leaves no word.
	type variable struct {
		value     string
		skippable bool
	}
	variables := map[string]variable{}
	var written map[string]int
	resolve := func(word *lineWord, skippable bool) (string, bool) {
		if word.plain {
			return string(word.value), true
		}
		found := textVariableRe.FindStringSubmatch(text[word.start:word.end])
		if found == nil {
			return "", false
		}
		name := found[1] + found[2] + found[3] + found[4]
		known, assigned := variables[name]
		if !assigned || (known.skippable && !skippable) {
			return "", false
		}
		if written == nil {
			written = writtenNames(text)
		}
		if written[name] != 1 {
			return "", false
		}
		return known.value, true
	}

	var spans [][2]int
	before := ""
	// Whether an earlier command may run in the background, and an agent
	// before.
	background, agent := false, false
	for _, segment := range segments {
		skippable := before == "&&" || before == "||"
		background = background || before == "&"
		before = segment.end
		if len(segment.words) == 0 {
			continue
		}
		if names := assignedNames(segment.words); names != nil {
			// As the end of its list, no later `&` sends it to the background.
			inThisShell := !segment.piped && !segment.redirected && (segment.end == "" || segment.end == ";" || segment.end == "\n")
			for index, word := range segment.words {
				if !textOwnNameRe.MatchString(names[index]) {
					return text
				}
				value := word.value[len(names[index])+1:]
				if inThisShell && word.plain && textPlainValueRe.Match(value) {
					variables[names[index]] = variable{string(value), skippable}
				}
			}
			continue
		}
		words, kind, listed := textWords(segment.words, resolve)
		if !listed {
			return diagnosticDecision(text, segments)
		}
		if kind == textReserved {
			return withSource(text, words)
		}
		if segment.doc && len(segments) == 1 {
			spans = append(spans, docCitations(text, segment, kind, words)...)
		}
		// What an agent writes, or its answer in a file, may be what a later
		// command runs, and a command in the background may run after it.
		if first := segment.words[0]; agent && !(first.plain && textAfterAgent[string(first.value)]) {
			return text
		}
		if kind == textKept {
			if background {
				return text
			}
			agent = true
		}
		if kind == textCompanion || (kind != textKept && writesFile) || (kind == textPrinted && pipes) {
			continue
		}
		for _, word := range words {
			spans = append(spans, word.texts...)
		}
		for _, heredoc := range segment.heredocs {
			if heredoc.quoted {
				spans = append(spans, [2]int{heredoc.start, heredoc.end})
			}
		}
	}

	sort.Slice(spans, func(a, b int) bool { return spans[a][0] < spans[b][0] })
	var out strings.Builder
	at := 0
	for _, span := range spans {
		if span[1] > span[0] {
			out.WriteString(text[at:span[0]])
			out.WriteByte('_')
			at = span[1]
		}
	}
	out.WriteString(text[at:])
	return out.String()
}

// hostOS is the system whose shell reads the commands; tests replace it.
var hostOS = runtime.GOOS

// posixShellTools are the hosts' shell tools, by their normalized name: `Bash`,
// `bash`, Cursor's `Shell` and agy's `run_command`.
var posixShellTools = shellSet("bash", "shell", "runcommand")

// readByPosixShell is true when a POSIX shell reads the call's commands, and
// not interactively. On Windows cmd or PowerShell may, with other quotes; a
// terminal is interactive (`!` expands), and it or another tool may reach any
// shell.
func readByPosixShell(toolName string) bool {
	return hostOS != "windows" && posixShellTools[toolNamePunctuationRe.ReplaceAllString(strings.ToLower(toolName), "")]
}

// textShellScriptRe is the option of a shell that runs a script.
var textShellScriptRe = regexp.MustCompile(`^-[A-Za-z]*c[A-Za-z]*$`)

// shellScripts returns the scripts a command line runs with `sh -c`, without
// their quotes. Which word is the script depends on the shell's options
// (`-c -- …`, `-c -e …`), so every word after the `-c` counts as one.
func shellScripts(command string) []string {
	var scripts []string
	for _, seg := range commandSegments(shellTokens(command)) {
		program, args, ok := simpleCommand(seg.words)
		if !ok || !shellPrograms[program] {
			continue
		}
		found := false
		for _, arg := range args {
			if found {
				scripts = append(scripts, arg.value)
			}
			found = found || textShellScriptRe.MatchString(arg.value)
		}
	}
	return scripts
}

// ruleTexts returns what the rules and the `git commit` guards read of a
// command line: the line without the text it only carries (E1.116), and the
// scripts of its `sh -c`.
func ruleTexts(command string, posix bool, depth int) []string {
	texts := []string{command}
	if posix {
		texts[0] = withoutTextArguments(command)
	}
	if depth < maxShellDepth {
		for _, script := range shellScripts(command) {
			texts = append(texts, ruleTexts(script, posix, depth+1)...)
		}
	}
	return texts
}
