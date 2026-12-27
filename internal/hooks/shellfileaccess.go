package hooks

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// shellToken is a word (quotes removed) or an operator of a command line.
type shellToken struct {
	value                         string
	literal, operator, descriptor bool
	pos, end, opens, closes       int
}

var shellDescriptorRe = regexp.MustCompile(`^(?:\d+|\*)$`)
var shellFdOrDashRe = regexp.MustCompile(`^(?:\d+|-)$`)

// shellTokens returns the words and operators of a command line, mirroring
// shellTokens in shell-file-access.js. A word with an expansion is not
// literal, and heredoc bodies are skipped as data.
func shellTokens(command string) []shellToken {
	return shellTokensWith(command, false)
}

// shellTokensWith also returns, with emptyWords, a quoted empty word
// (`grep ” file`) as a word.
func shellTokensWith(command string, emptyWords bool) []shellToken {
	return tokenizeShell(command, emptyWords, false)
}

func tokenizeShell(command string, emptyWords, groups bool) []shellToken {
	type token = shellToken
	var tokens []token
	var word []rune
	var quote rune
	heredoc := ""
	stripTabs, literal, ansi, quoted := false, true, false, false
	start, opens, closes, substDepth := -1, 0, 0, 0
	chars := []rune(command)
	flush := func(descriptor bool, endPos int) {
		if len(word) > 0 || (emptyWords && quoted) {
			last := len(tokens) - 1
			if last >= 0 && tokens[last].operator && (tokens[last].value == "<<" || tokens[last].value == "<<-") {
				heredoc = string(word)
				stripTabs = tokens[last].value == "<<-"
			}
			pos := start
			if pos < 0 {
				pos = 0
			}
			tokens = append(tokens, token{value: string(word), literal: literal, descriptor: descriptor, pos: pos, end: endPos, opens: opens, closes: closes})
		}
		word = nil
		literal, quoted = true, false
		start, opens, closes = -1, 0, 0
	}
	for i := 0; i < len(chars); i++ {
		ch := chars[i]
		// $'…' (ANSI-C quoting): a backslash escapes the next character, so \'
		// does not close it; other escapes stay as written.
		if ansi {
			if ch == '\\' && i+1 < len(chars) {
				i++
				if chars[i] != '\'' {
					word = append(word, '\\')
				}
				word = append(word, chars[i])
			} else if ch == '\'' {
				ansi = false
				quoted = true
			} else {
				word = append(word, ch)
			}
			closes = 0
			continue
		}
		if quote == 0 && ch == '$' && i+1 < len(chars) && chars[i+1] == '\'' {
			if start < 0 {
				start = i
			}
			ansi, literal, closes = true, false, 0
			i++
			continue
		}
		if ch == quote {
			quote = 0
			quoted = true
			continue
		}
		if quote == 0 && (ch == '"' || ch == '\'') {
			if start < 0 {
				start = i
			}
			quote, closes = ch, 0
			continue
		}
		if quote == 0 && ch == '<' && i+1 < len(chars) && chars[i+1] == '<' {
			flush(!quoted && shellDescriptorRe.MatchString(string(word)), i)
			i++
			value := "<<"
			if i+1 < len(chars) && (chars[i+1] == '-' || chars[i+1] == '<') {
				i++
				value += string(chars[i])
			}
			tokens = append(tokens, token{value: value, operator: true, pos: i, end: i + 1})
			continue
		}
		if quote == 0 && ch == '#' && len(word) == 0 {
			for i+1 < len(chars) && chars[i+1] != '\n' {
				i++
			}
			continue
		}
		// A backslash before a line break continues the line: both go.
		if quote != '\'' && ch == '\\' && i+1 < len(chars) && (chars[i+1] == '\n' || (chars[i+1] == '\r' && i+2 < len(chars) && chars[i+2] == '\n')) {
			startBreak := i
			i++
			if chars[i] == '\r' {
				i++
			}
			if last := len(tokens) - 1; groups && last >= 0 && tokens[last].operator && tokens[last].end == startBreak {
				tokens[last].end = i + 1
			}
			continue
		}
		escapedGroup := groups && quote == 0 && i+1 < len(chars) && strings.ContainsRune("()", chars[i+1])
		if quote != '\'' && (ch == '`' || (ch == '\\' && i+1 < len(chars) && (escapedGroup || strings.ContainsRune(" \t\r\n\"';&|<>\\`", chars[i+1])))) {
			if start < 0 {
				start = i
			}
			closes = 0
			i++
			if i < len(chars) {
				word = append(word, chars[i])
			}
			continue
		}
		// Attribution and directory changes need unquoted parentheses as operators.
		if groups && quote == 0 && substDepth == 0 && (ch == ')' || (ch == '(' && !(i > 0 && strings.ContainsRune("$<>", chars[i-1])))) {
			flush(false, i)
			tokens = append(tokens, token{value: string(ch), operator: true, pos: i, end: i + 1})
			continue
		}
		if quote == 0 && strings.ContainsRune(" \t\r\n;&|<>", ch) {
			flush((ch == '>' || ch == '<') && !quoted && shellDescriptorRe.MatchString(string(word)), i)
			if strings.ContainsRune(";&|<>\n", ch) {
				tokens = append(tokens, token{value: string(ch), operator: true, pos: i, end: i + 1})
			}
			// Without its delimiter (`$((1<<2))` is no heredoc) nothing is skipped.
			if ch == '\n' && heredoc != "" {
				offset := i + 1
				for offset < len(chars) {
					end := offset
					for end < len(chars) && chars[end] != '\n' {
						end++
					}
					line := strings.TrimSuffix(string(chars[offset:end]), "\r")
					if stripTabs {
						line = strings.TrimLeft(line, "\t")
					}
					if line == heredoc {
						i = end
						break
					}
					offset = end + 1
				}
				heredoc = ""
			}
			continue
		}
		if start < 0 {
			start = i
		}
		if quote != '\'' && strings.ContainsRune("$*?()", ch) {
			literal = false
		}
		if quote == 0 {
			if ch == '(' {
				if substDepth > 0 || (i > 0 && strings.ContainsRune("$<>", chars[i-1])) {
					substDepth++
				} else if !quoted && len(word) == opens {
					opens++
				}
				closes = 0
			} else if ch == ')' {
				if substDepth > 0 {
					substDepth--
					closes = 0
				} else {
					closes++
				}
			} else {
				closes = 0
			}
		} else {
			closes = 0
		}
		word = append(word, ch)
	}
	if quote == 0 && !ansi {
		flush(false, len(chars))
	}
	return tokens
}

// The sets and expressions below mirror shell-file-access.js.
var (
	// Commands that print the content of their file operands.
	shellReaders = shellSet("cat", "head", "tail", "less", "more", "type", "get-content", "gc", "grep", "sed", "awk", "base64", "xxd", "od", "tar", "scp", "cp",
		"sort", "nl", "tac", "rev", "cut", "rg", "uniq", "strings", "hexdump", "diff", "jq", "yq", "bat")
	// Their first operand is a pattern, a program or a filter, not a file.
	shellPatternFirst = shellSet("grep", "rg", "sed", "awk", "jq", "yq")
	// An option that already gave the pattern (`-e pattern`, `-f file`,
	// `--regexp=pattern`); alone, its value is the next word.
	shellPatternOptionRe      = regexp.MustCompile(`^(?:-[A-Za-z]*[ef]|-[ef].+|--(?:regexp|file|expression|from-file)(?:=.*)?)$`)
	shellPatternOptionAloneRe = regexp.MustCompile(`^(?:-[A-Za-z]*[ef]|--(?:regexp|file|expression|from-file))$`)
	// jq and yq take their filter from a file with `-f`; their `-e` sets the
	// exit status and has no value.
	shellFilterFirst         = shellSet("jq", "yq")
	shellFilterOptionRe      = regexp.MustCompile(`^(?:-[A-Za-z]*f|--from-file(?:=.*)?)$`)
	shellFilterOptionAloneRe = regexp.MustCompile(`^(?:-[A-Za-z]*f|--from-file)$`)
	shellCountOptions        = shellSet("-n", "-c", "--lines", "--bytes")
	shellContentOptions      = shellSet("-encoding", "-totalcount", "-tail", "-readcount")
	// ssh reads the identity and options itself: their values never leave the host.
	shellScpOptions = shellSet("-i", "-o")
	// Commands that use a file a name denies without printing it.
	shellNameOnly = shellSet("ssh", "sftp", "ssh-add", "ssh-keygen", "chmod", "chown", "ls", "stat", "test", "[", "rm", "touch", "echo", "printf", "find", "ssh-copy-id", "ansible", "ansible-playbook", "mkdir", "rmdir", "cd")
	// The command is the next word that is not an option.
	shellWrappers = shellSet("sudo", "doas", "env", "command", "exec", "nohup", "time", "nice", "timeout", "if", "then", "else", "elif", "while", "until", "do", "!")
	// The options of a wrapper whose value is the next word.
	shellUserOptions = shellSet("-u", "-g", "-C", "-D", "-h", "-p", "-r", "-t", "-U", "-T", "-R", "-a",
		"--user", "--group", "--chdir", "--host", "--prompt", "--role", "--type", "--other-user", "--close-from", "--command-timeout", "--chroot", "--auth-type")
	shellWrapperValueOptions = map[string]map[string]bool{
		"sudo": shellUserOptions, "doas": shellUserOptions, "nice": shellSet("-n", "--adjustment"),
		"env": shellSet("-u", "-C", "--unset", "--chdir"), "exec": shellSet("-a"), "time": shellSet("-o", "-f", "--output", "--format"),
		"timeout": shellSet("-s", "-k", "--signal", "--kill-after"),
	}
	// The operands a wrapper takes before its command: the duration of timeout.
	shellWrapperOperands = map[string]int{"timeout": 1}
	// `env -S <string>` splits its value into the command and its arguments.
	shellSplitStringRe = regexp.MustCompile(`(?s)^(?:-[^uCS-]*S|--split-string=?)(.*)$`)
	// `sh -c <command>` runs another command line; an interpreter runs code.
	shellShells        = shellSet("sh", "bash", "zsh", "dash", "ksh")
	shellCodeOptionRe  = regexp.MustCompile(`^-[A-Za-z]*c$`)
	shellInterpreterRe = regexp.MustCompile(`^(?:python[0-9.]*|node|nodejs|deno|bun|ruby|perl|php)$`)
	// `-c`, `-e`, `-p`, `-r` and their clusters (`-pe`, `-lane`).
	shellInterpreterCodeRe = regexp.MustCompile(`^(?:--eval|--print|-[A-Za-z]*[ceEpr])$`)
	shellAssignmentRe      = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*=`)
	shellBlankRe           = regexp.MustCompile(`[ \t\r\n]`)
	shellCodeSplitRe       = regexp.MustCompile(`[^A-Za-z0-9_.~/\\$*?-]+`)
	shellCodeStringRe      = regexp.MustCompile("'[^']*'|\"[^\"]*\"|`[^`]*`")
	shellKeyExtRe          = regexp.MustCompile(`\.(?:key|pem)$`)
	shellChdirOptionRe     = regexp.MustCompile(`(?:^|\s)--chdir(?:[\s=]|$)|\benv\b[^\n;&|]*\s-C|\bsudo\b[^\n;&|]*\s-D`)
	// The private keys OpenSSH names by default.
	shellKeyNames = shellSet("id_rsa", "id_dsa", "id_ecdsa", "id_ed25519", "id_ecdsa_sk", "id_ed25519_sk", "id_xmss")
)

const shellMaxNesting = 2

func shellSet(values ...string) map[string]bool {
	set := make(map[string]bool, len(values))
	for _, value := range values {
		set[value] = true
	}
	return set
}

// ungroup removes the grouping characters around a word: `(cat`, `id_rsa)`.
func ungroup(word string) string {
	return strings.TrimRight(strings.TrimLeft(word, "({`"), ")}`;")
}

// unparenthesized returns a word without the parentheses of a subshell around
// it: `(cat`, `.npmrc)`.
func unparenthesized(word string) string {
	return strings.TrimRight(strings.TrimLeft(word, "("), ")")
}

// openParentheses counts the parentheses a word opens minus the ones it closes.
func openParentheses(word string) int {
	return strings.Count(word, "(") - strings.Count(word, ")")
}

// shellOperand is the file an operand names: without the parentheses of a
// subshell when the word is not literal.
func shellOperand(tok shellToken) string {
	if tok.literal {
		return tok.value
	}
	return unparenthesized(tok.value)
}

func shellCommandName(word string) string {
	word = ungroup(word)
	if m := cmdGluedRe.FindStringSubmatch(word); m != nil {
		return strings.ToLower(m[1])
	}
	if index := strings.LastIndexAny(word, `/\`); index >= 0 {
		word = word[index+1:]
	}
	return strings.TrimSuffix(strings.ToLower(word), ".exe")
}

func parseWrapperCluster(wrapper, val string) (chdir string, valueNext, chdirNext, ok bool) {
	if len(val) <= 2 || val[1] == '-' {
		return "", false, false, false
	}
	opts := shellWrapperValueOptions[wrapper]
	var cd byte
	if wrapper == "env" {
		cd = 'C'
	} else if wrapper == "sudo" || wrapper == "doas" {
		cd = 'D'
	}
	for k := 1; k < len(val); k++ {
		if val[k] == cd {
			if k < len(val)-1 {
				return val[k+1:], false, false, true
			}
			return "", true, true, true
		}
		if opts["-"+val[k:k+1]] {
			return "", k == len(val)-1, false, true
		}
	}
	return "", false, false, false
}

// subshellOpens and subshellCloses count unmatched unquoted leading `(` or
// trailing `)` around a token, leaving quoted and balanced parentheses intact.
func subshellOpens(tok shellToken) int {
	if tok.opens <= 0 {
		return 0
	}
	return min(tok.opens, max(0, openParentheses(tok.value)))
}

func subshellCloses(tok shellToken) int {
	if tok.closes <= 0 {
		return 0
	}
	return min(tok.closes, max(0, -openParentheses(tok.value)))
}

// shellVisitor receives the simple commands of a command line: command names
// each one, word its other words, input the target of a `<` redirection,
// output the target of an output redirection, and assignment the `NAME=value`
// words before the command.
type shellVisitor struct {
	directoryChanges bool
	command          func(name string, tok shellToken)
	commandChdir     func(name string, tok shellToken, chdir string)
	word             func(name string, tok shellToken)
	input            func(tok shellToken)
	output           func(tok shellToken)
	assignment       func(tok shellToken)
	openSubshell     func(count int)
	closeSubshell    func(count int, pos int)
	end              func(op string)
}

func walkShellCommands(command string, visit shellVisitor) {
	name, redirect, wrapper, wrapperChdir := "", "", "", ""
	wrapperValue, wrapperChdirNext, split := false, false, false
	operands, group := 0, 0
	tokens := tokenizeShell(command, true, visit.directoryChanges)
	resetCmd := func() {
		name, wrapper, wrapperChdir = "", "", ""
		wrapperValue, wrapperChdirNext, split = false, false, false
		operands = 0
	}
	for index := 0; index < len(tokens); index++ {
		tok := tokens[index]
		// The body of a process substitution (`<(cat a | sort)`) is walked as
		// a command substitution: here its words are not operands.
		if group > 0 {
			if !tok.operator {
				group = max(0, group+openParentheses(tok.value))
			}
			continue
		}
		if tok.operator {
			if redirect != "" {
				if tok.value == "&" && (redirect == ">" || redirect == "<") {
					redirect += "&"
					continue
				}
				if tok.value == ">" && (redirect == ">" || redirect == "<") {
					redirect = ">"
					continue
				}
				if tok.value == "|" && redirect == ">" {
					continue
				}
			}
			if tok.value == "&" && index+1 < len(tokens) && tokens[index+1].operator && tokens[index+1].value == ">" {
				redirect = ">"
				index++
				continue
			}
			// A function signature or case pattern ends at an unquoted right parenthesis.
			if strings.Contains(";&|\n)", tok.value) {
				if visit.end != nil {
					visit.end(tok.value)
				}
				resetCmd()
				redirect = ""
				continue
			}
			if tok.value == ">" {
				redirect = ">"
			} else if tok.value == "<" {
				redirect = "<"
			} else if strings.HasPrefix(tok.value, "<<") {
				redirect = "<<"
			}
			continue
		}
		if redirect != "" {
			closes := subshellCloses(tok)
			if strings.HasPrefix(tok.value, "(") {
				group = max(0, openParentheses(tok.value))
			} else if redirect == "<" {
				visit.input(tok)
			} else if redirect == ">" || (redirect == ">&" && !shellFdOrDashRe.MatchString(tok.value)) {
				if visit.output != nil {
					visit.output(tok)
				}
			}
			redirect = ""
			if closes > 0 {
				if visit.end != nil {
					visit.end(")")
				}
				if visit.closeSubshell != nil {
					visit.closeSubshell(closes, tok.end)
				}
				resetCmd()
			}
			continue
		}
		if tok.descriptor && index+1 < len(tokens) && tokens[index+1].operator && (tokens[index+1].value == ">" || tokens[index+1].value == "<") {
			continue
		}
		opens := subshellOpens(tok)
		closes := subshellCloses(tok)
		if opens > 0 && visit.openSubshell != nil {
			visit.openSubshell(opens)
		}
		if closes > 0 && closes == len(tok.value) {
			if visit.end != nil {
				visit.end(")")
			}
			if visit.closeSubshell != nil {
				visit.closeSubshell(closes, tok.end)
			}
			resetCmd()
			continue
		}
		if name != "" {
			visit.word(name, tok)
			if closes > 0 {
				if visit.end != nil {
					visit.end(")")
				}
				if visit.closeSubshell != nil {
					visit.closeSubshell(closes, tok.end)
				}
				resetCmd()
			}
			continue
		}
		if wrapperValue {
			if wrapperChdirNext {
				wrapperChdir = tok.value
				wrapperChdirNext = false
			}
			wrapperValue = false
			continue
		}
		if wrapper == "env" {
			value, found := tok.value, split
			if !found {
				if match := shellSplitStringRe.FindStringSubmatch(tok.value); match != nil {
					value, found = match[1], true
				}
			}
			if found {
				split = value == ""
				if !split {
					spliced := shellTokensWith(value, true)
					for k := range spliced {
						spliced[k].pos = tok.pos
						spliced[k].end = tok.end
					}
					rest := append(spliced, tokens[index+1:]...)
					tokens = append(tokens[:index+1:index+1], rest...)
				}
				continue
			}
		}
		if strings.HasPrefix(tok.value, "-") {
			if (wrapper == "env" || wrapper == "sudo" || wrapper == "doas") && strings.HasPrefix(tok.value, "--chdir=") {
				wrapperChdir = tok.value[len("--chdir="):]
				continue
			}
			if wrapper == "env" && strings.HasPrefix(tok.value, "-C") && len(tok.value) > 2 {
				wrapperChdir = tok.value[2:]
				continue
			}
			if (wrapper == "sudo" || wrapper == "doas") && strings.HasPrefix(tok.value, "-D") && len(tok.value) > 2 {
				wrapperChdir = tok.value[2:]
				continue
			}
			if chdir, vNext, cNext, ok := parseWrapperCluster(wrapper, tok.value); ok {
				if chdir != "" {
					wrapperChdir = chdir
				}
				wrapperValue, wrapperChdirNext = vNext, cNext
				continue
			}
			wrapperValue = shellWrapperValueOptions[wrapper][tok.value]
			wrapperChdirNext = wrapperValue && ((wrapper == "env" && (tok.value == "-C" || tok.value == "--chdir")) ||
				((wrapper == "sudo" || wrapper == "doas") && (tok.value == "-D" || tok.value == "--chdir")))
			continue
		}
		if tok.value == "" {
			continue
		}
		if operands > 0 {
			operands--
			continue
		}
		if shellAssignmentRe.MatchString(tok.value) {
			if visit.assignment != nil {
				visit.assignment(tok)
			}
			continue
		}
		candidate := shellCommandName(tok.value)
		// Skip only complete case patterns. A | in an ordinary pipeline
		// must still expose the next command to the directory guard.
		if visit.directoryChanges && tok.value == "case" && tok.end-tok.pos == 4 &&
			index+2 < len(tokens) && !tokens[index+1].operator && tokens[index+2].value == "in" {
			j := index + 3
			for j < len(tokens) && tokens[j].operator && tokens[j].value == "\n" {
				j++
			}
			if j < len(tokens) && tokens[j].operator && tokens[j].value == "(" {
				j++
			}
			for ; j+1 < len(tokens) && !tokens[j].operator && tokens[j+1].operator; j += 2 {
				if tokens[j+1].value == ")" {
					index = j
				}
				if tokens[j+1].value != "|" {
					break
				}
			}
		}
		// Bash also accepts function declarations without parentheses.
		if visit.directoryChanges && candidate == "function" && index+2 < len(tokens) && tokens[index+2].value == "{" {
			index++
			continue
		}
		if shellWrappers[candidate] {
			wrapper = candidate
			operands = shellWrapperOperands[candidate]
			continue
		}
		// A grouping word alone (`(`, `{`) names no command: the next word does.
		if candidate == "" {
			continue
		}
		name = candidate
		if visit.commandChdir != nil {
			visit.commandChdir(name, tok, wrapperChdir)
		} else if visit.command != nil {
			visit.command(name, tok)
		}
		wrapperChdir = ""
		if closes > 0 {
			if visit.end != nil {
				visit.end(")")
			}
			if visit.closeSubshell != nil {
				visit.closeSubshell(closes, tok.end)
			}
			resetCmd()
		}
	}
	if visit.end != nil {
		visit.end("")
	}
}

type shellSub struct {
	body   string
	offset int
}

// substitutionAt adds the body of the command substitution that starts at
// index, if any, and returns the index of its last character; otherwise it
// returns index.
func substitutionAt(chars []rune, index int, bodies *[]shellSub, process bool) int {
	if chars[index] == '`' {
		for end := index + 1; end < len(chars); end++ {
			if chars[end] == '`' {
				*bodies = append(*bodies, shellSub{body: string(chars[index+1 : end]), offset: index})
				return end
			}
		}
		return len(chars)
	}
	opens := chars[index] == '$' || (process && (chars[index] == '<' || chars[index] == '>'))
	if opens && index+1 < len(chars) && chars[index+1] == '(' && !(index+2 < len(chars) && chars[index+2] == '(') {
		depth, end, q := 1, index+2, ""
		for end < len(chars) && depth > 0 {
			c := chars[end]
			switch {
			case q == "'":
				if c == '\'' {
					q = ""
				}
			case q == "$'":
				if c == '\\' {
					end++
				} else if c == '\'' {
					q = ""
				}
			case q == `"`:
				if c == '\\' {
					end++
				} else if c == '"' {
					q = ""
				}
			case c == '\\':
				end++
			case c == '\'':
				q = "'"
			case c == '$' && end+1 < len(chars) && chars[end+1] == '\'':
				q = "$'"
				end++
			case c == '"':
				q = `"`
			case c == '(':
				depth++
			case c == ')':
				depth--
			}
			end++
		}
		last := end
		if depth == 0 {
			last = end - 1
		}
		*bodies = append(*bodies, shellSub{body: string(chars[index+2 : last]), offset: index})
		return end - 1
	}
	return index
}

type shellHeredoc struct {
	word              string
	quoted, stripTabs bool
}

// heredocBody returns the body of a heredoc that starts at start, up to the
// line that is its delimiter, and the index where that line ends; ok is false
// without that line.
func heredocBody(chars []rune, start int, heredoc shellHeredoc) (body []rune, end int, ok bool) {
	offset := start
	for offset <= len(chars) {
		end = offset
		for end < len(chars) && chars[end] != '\n' {
			end++
		}
		line := strings.TrimSuffix(string(chars[offset:end]), "\r")
		if heredoc.stripTabs {
			line = strings.TrimLeft(line, "\t")
		}
		if line == heredoc.word {
			return chars[start:offset], end, true
		}
		if end >= len(chars) {
			return nil, 0, false
		}
		offset = end + 1
	}
	return nil, 0, false
}

var heredocStartRe = regexp.MustCompile(`^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|(\\?)([^ \t\n;&|<>()'"]+))`)

// shellSubstitutionsWithOffsets returns the command lines a command
// substitution runs together with their rune offset in command. Mirrors
// shellSubstitutionsWithOffsets in shell-file-access.js.
func shellSubstitutionsWithOffsets(command string) []shellSub {
	var bodies []shellSub
	chars := []rune(command)
	quote := ""
	var heredoc *shellHeredoc
	wordStart := true
	for i := 0; i < len(chars); i++ {
		ch := chars[i]
		if quote == "'" {
			if ch == '\'' {
				quote = ""
			}
			continue
		}
		if quote == "$'" {
			if ch == '\\' {
				i++
			} else if ch == '\'' {
				quote = ""
			}
			continue
		}
		if ch == '\\' {
			i++
			wordStart = false
			continue
		}
		if quote == "" {
			if ch == '#' && wordStart {
				for i+1 < len(chars) && chars[i+1] != '\n' {
					i++
				}
				continue
			}
			if ch == '\'' {
				quote, wordStart = "'", false
				continue
			}
			if ch == '$' && i+1 < len(chars) && chars[i+1] == '\'' {
				quote, wordStart = "$'", false
				i++
				continue
			}
			if ch == '<' && i+1 < len(chars) && chars[i+1] == '<' {
				var found []string
				if !(i+2 < len(chars) && chars[i+2] == '<') {
					found = heredocStartRe.FindStringSubmatch(string(chars[i:]))
				}
				if found != nil {
					next := shellHeredoc{stripTabs: found[1] == "-"}
					switch {
					case strings.HasPrefix(strings.TrimLeft(found[0][2+len(found[1]):], " \t"), "'"):
						next.word, next.quoted = found[2], true
					case strings.HasPrefix(strings.TrimLeft(found[0][2+len(found[1]):], " \t"), `"`):
						next.word, next.quoted = found[3], true
					default:
						next.word, next.quoted = found[5], found[4] != ""
					}
					heredoc = &next
					i += len([]rune(found[0])) - 1
				} else {
					i += 2
				}
				wordStart = false
				continue
			}
			if ch == '\n' && heredoc != nil {
				if body, end, ok := heredocBody(chars, i+1, *heredoc); ok {
					if !heredoc.quoted {
						bodyStart := i + 1
						var inner []shellSub
						for at := 0; at < len(body); at++ {
							if body[at] == '\\' {
								at++
							} else {
								at = substitutionAt(body, at, &inner, false)
							}
						}
						for _, item := range inner {
							bodies = append(bodies, shellSub{body: item.body, offset: bodyStart + item.offset})
						}
					}
					i = end
				}
				heredoc = nil
				wordStart = true
				continue
			}
		}
		if ch == '"' {
			if quote != "" {
				quote = ""
			} else {
				quote = `"`
			}
			wordStart = false
			continue
		}
		if end := substitutionAt(chars, i, &bodies, quote == ""); end != i {
			i = end
			wordStart = false
			continue
		}
		wordStart = quote == "" && strings.ContainsRune(" \t\r\n;&|(", ch)
	}
	return bodies
}

func shellSubstitutions(command string) []string {
	subs := shellSubstitutionsWithOffsets(command)
	bodies := make([]string, len(subs))
	for i, s := range subs {
		bodies[i] = s.body
	}
	return bodies
}

// extractShellReadPaths returns the literal files a command line reads: the
// operands of the readers and the targets of `<`. Bounded recognizer,
// mirrored in shell-file-access.js; it resolves no expansion.
func extractShellReadPaths(command string) []string {
	return shellReadPaths(command, false, 0)
}

// extractShellReadPathsExpanded also returns the words with an expansion or a
// glob (their name still classifies the file) and the reads of a command
// substitution.
func extractShellReadPathsExpanded(command string) []string {
	return shellReadPaths(command, true, 0)
}

func shellReadPaths(command string, expansions bool, depth int) []string {
	var paths []string
	reader, skipValue, codeNext, pattern := false, false, false, false
	walkShellCommands(command, shellVisitor{
		input: func(tok shellToken) {
			if tok.literal || expansions {
				paths = append(paths, tok.value)
			}
		},
		command: func(name string, tok shellToken) {
			reader = shellReaders[name] && (tok.literal || !strings.ContainsAny(tok.value, "$*?"))
			skipValue, codeNext = false, false
			pattern = shellPatternFirst[name]
		},
		word: func(name string, tok shellToken) {
			if shellShells[name] {
				if codeNext && depth < shellMaxNesting {
					paths = append(paths, shellReadPaths(tok.value, expansions, depth+1)...)
				}
				codeNext = !codeNext && shellCodeOptionRe.MatchString(tok.value)
				return
			}
			if !reader {
				return
			}
			if skipValue {
				skipValue = false
				return
			}
			option := strings.ToLower(tok.value)
			valueOption := ((name == "head" || name == "tail") && shellCountOptions[option]) ||
				((name == "get-content" || name == "gc") && shellContentOptions[option]) ||
				(name == "scp" && shellScpOptions[option])
			if valueOption {
				skipValue = true
				return
			}
			givesPattern, takesValue := shellPatternOptionRe, shellPatternOptionAloneRe
			if shellFilterFirst[name] {
				givesPattern, takesValue = shellFilterOptionRe, shellFilterOptionAloneRe
			}
			if shellPatternFirst[name] && givesPattern.MatchString(tok.value) {
				pattern = false
				skipValue = takesValue.MatchString(tok.value)
				return
			}
			if strings.HasPrefix(tok.value, "-") {
				return
			}
			if pattern {
				pattern = false
				return
			}
			if operand := shellOperand(tok); operand != "" && (tok.literal || expansions) {
				paths = append(paths, operand)
			}
		},
	})
	if expansions && depth < shellMaxNesting {
		for _, body := range shellSubstitutions(command) {
			paths = append(paths, shellReadPaths(body, expansions, depth+1)...)
		}
	}
	return paths
}

// extractShellCodeFiles returns the file names an interpreter with inline
// code may open: the string literals of the code, cut into path-shaped
// pieces, and the operands after it. An identifier of the code is not a file
// name. Mirrors extractShellCodeFiles in shell-file-access.js.
func extractShellCodeFiles(command string) []string {
	return shellCodeFiles(command, 0)
}

func shellCodeFiles(command string, depth int) []string {
	var files []string
	codeNext, code := false, false
	walkShellCommands(command, shellVisitor{
		input:   func(shellToken) {},
		command: func(string, shellToken) { codeNext, code = false, false },
		word: func(name string, tok shellToken) {
			if shellShells[name] {
				if codeNext && depth < shellMaxNesting {
					files = append(files, shellCodeFiles(tok.value, depth+1)...)
				}
				codeNext = !codeNext && shellCodeOptionRe.MatchString(tok.value)
				return
			}
			if !shellInterpreterRe.MatchString(name) {
				return
			}
			if codeNext {
				codeNext, code = false, true
				for _, literal := range shellCodeStringRe.FindAllString(tok.value, -1) {
					for _, piece := range shellCodeSplitRe.Split(literal[1:len(literal)-1], -1) {
						if piece != "" {
							files = append(files, piece)
						}
					}
				}
			} else if shellInterpreterCodeRe.MatchString(tok.value) {
				codeNext = true
			} else if code && tok.value != "" && !strings.HasPrefix(tok.value, "-") && !shellBlankRe.MatchString(tok.value) {
				files = append(files, shellOperand(tok))
			}
		},
	})
	if depth < shellMaxNesting {
		for _, body := range shellSubstitutions(command) {
			files = append(files, shellCodeFiles(body, depth+1)...)
		}
	}
	return files
}

// extractShellNamedFiles returns the words of a command line that may name a
// file, whatever the command: every word without blanks, and what follows its
// `=`. A nested shell or a command substitution is walked as another command
// line. Mirrors extractShellNamedFiles in shell-file-access.js.
func extractShellNamedFiles(command string) []string {
	return shellNamedFiles(command, 0)
}

func shellNamedFiles(command string, depth int) []string {
	var files []string
	add := func(word string) {
		if word == "" || shellBlankRe.MatchString(word) {
			return
		}
		files = append(files, ungroup(word))
		if equals := strings.Index(word, "="); equals > 0 {
			files = append(files, ungroup(word[equals+1:]))
		}
	}
	skipValue, codeNext := false, false
	walkShellCommands(command, shellVisitor{
		input:      func(tok shellToken) { add(tok.value) },
		assignment: func(tok shellToken) { add(tok.value) },
		command: func(name string, tok shellToken) {
			skipValue, codeNext = false, false
			if !shellNameOnly[name] {
				add(tok.value)
			}
		},
		word: func(name string, tok shellToken) {
			if shellNameOnly[name] {
				return
			}
			if skipValue {
				skipValue = false
				return
			}
			if shellShells[name] {
				if codeNext && depth < shellMaxNesting {
					files = append(files, shellNamedFiles(tok.value, depth+1)...)
				} else if !codeNext {
					add(tok.value)
				}
				codeNext = !codeNext && shellCodeOptionRe.MatchString(tok.value)
				return
			}
			if name == "scp" && shellScpOptions[strings.ToLower(tok.value)] {
				skipValue = true
				return
			}
			add(tok.value)
		},
	})
	if depth < shellMaxNesting {
		for _, body := range shellSubstitutions(command) {
			files = append(files, shellNamedFiles(body, depth+1)...)
		}
	}
	return files
}

func shellBaseName(file string) string {
	if index := strings.LastIndexAny(file, `/\`); index >= 0 {
		file = file[index+1:]
	}
	return strings.ToLower(file)
}

// classifyNamedFile classifies a string of inline code that may not be a
// file: a dictionary key, a property name. A name that only looks like a
// private key (`id_token`, `ssl.key`) counts when it is one of the OpenSSH
// names, has an `id_` prefix and a `.key` or `.pem` extension, lives under a
// `.ssh` directory or exists on disk; a bare `credentials`, when it exists.
// exists may be nil.
func classifyNamedFile(file string, exists func(string) bool) *sensitiveFileClass {
	found := classifySensitiveFile(file)
	if found == nil {
		return nil
	}
	base := shellBaseName(file)
	onDisk := exists != nil && exists(file)
	if found.kind == "private-key" {
		sure := shellKeyNames[base] || (strings.HasPrefix(base, "id_") && shellKeyExtRe.MatchString(base)) || underSSHDirectory(file)
		if sure || onDisk {
			return found
		}
		return nil
	}
	if base == "credentials" && !strings.ContainsAny(file, `/\`) && !onDisk {
		return nil
	}
	return found
}

// namesSSHKey is true when a word of any command names an SSH private key: a
// file under a `.ssh` directory that the classifier denies (any name but the
// public ones, a glob or an expansion included), an OpenSSH name with a
// directory, or an `id_` name that exists on disk. A bare word is not enough,
// and neither is a `.key` extension: `--key=tls.key`, `{.data.key}` and
// `slides.key` are ordinary arguments, and curl or openssl use a key without
// printing it.
func namesSSHKey(file string, exists func(string) bool) bool {
	if class := classifySensitiveFile(file); class == nil || class.kind != "private-key" {
		return false
	}
	base := shellBaseName(file)
	if underSSHDirectory(file) {
		return true
	}
	if !strings.HasPrefix(base, "id_") {
		return false
	}
	return (shellKeyNames[base] && strings.ContainsAny(file, `/\`)) || (exists != nil && exists(file))
}

// shellReadFiles returns the files a command line reads, for the read guards:
// the operands of the readers and the files its inline code names.
func shellReadFiles(command string, exists func(string) bool) []string {
	files := extractShellReadPathsExpanded(command)
	for _, file := range extractShellCodeFiles(command) {
		if classifyNamedFile(file, exists) != nil {
			files = append(files, file)
		}
	}
	return files
}

// shellChangesDirectory is true when a command line changes directory: `cd`,
// `pushd` or `popd` as a command (behind a wrapper or a keyword, in a nested
// shell or a substitution), or the chdir option of a wrapper.
func shellChangesDirectory(command string, depth int) bool {
	found, codeNext := shellChdirOptionRe.MatchString(command), false
	walkShellCommands(command, shellVisitor{
		directoryChanges: true,
		input:            func(shellToken) {},
		command: func(name string, _ shellToken) {
			codeNext = false
			found = found || name == "cd" || name == "pushd" || name == "popd"
		},
		word: func(name string, tok shellToken) {
			if !shellShells[name] {
				return
			}
			if codeNext && depth < shellMaxNesting {
				found = found || shellChangesDirectory(tok.value, depth+1)
			}
			codeNext = !codeNext && shellCodeOptionRe.MatchString(tok.value)
		},
	})
	if depth < shellMaxNesting {
		for _, body := range shellSubstitutions(command) {
			found = found || shellChangesDirectory(body, depth+1)
		}
	}
	return found
}

// namesDeniedFile is true when the command line names a file the classifier
// denies by name: a file it reads (an operand of a reader, a `<` target, a
// string of inline code), or an SSH private key named by a word of any other
// command. A directory a reader walks is not a key file, whatever its name.
// exists and isDirectory may be nil.
func namesDeniedFile(command string, exists, isDirectory func(string) bool) bool {
	// After a change of directory the disk of the workspace says nothing
	// about an operand.
	moved := shellChangesDirectory(command, 0)
	for _, file := range shellReadFiles(command, exists) {
		directory := !moved && isDirectory != nil && isDirectory(file)
		if class := classifySensitivePath(file, directory); class != nil && class.action == "deny" {
			return true
		}
	}
	for _, file := range extractShellNamedFiles(command) {
		if namesSSHKey(file, exists) {
			return true
		}
	}
	return false
}

// expandHome returns a path with its leading tilde replaced by the home
// directory.
func expandHome(file string) string {
	if file == "~" || strings.HasPrefix(file, "~/") || strings.HasPrefix(file, `~\`) {
		if home, err := os.UserHomeDir(); err == nil {
			return home + file[1:]
		}
	}
	return file
}

// shellFileExists reports whether a word of a command line exists as a file,
// relative to the working directory of the hook.
func shellFileExists(file string) bool {
	absolute, err := filepath.Abs(expandHome(file))
	if err != nil {
		return false
	}
	info, err := os.Stat(absolute)
	return err == nil && info.Mode().IsRegular()
}

// shellDirectoryExists reports whether a word of a command line exists as a
// directory, relative to the working directory of the hook.
func shellDirectoryExists(file string) bool {
	absolute, err := filepath.Abs(expandHome(file))
	if err != nil {
		return false
	}
	info, err := os.Stat(absolute)
	return err == nil && info.IsDir()
}

// --- CLI-owned shell mutation guard (E1.160, REQ-hooks-029) ---
// Mirrors shellWritesCliOwned in scripts/hooks/lib/shell-file-access.js.

var (
	cliStateFileRe     = regexp.MustCompile(`^state\.yaml(?:\.|$)`)
	posixShortFlagRe   = regexp.MustCompile(`^[+-][A-Za-z]+$`)
	pwshCodeOptRe      = regexp.MustCompile(`(?i)^-(?:c|co|com|comm|comma|comman|command)$`)
	cmdCodeOptRe       = regexp.MustCompile(`(?is)^(?://?[a-bd-jl-z](?::(?:on|off|[0-9a-f]{1,2}))?)*//?[ck](.*)$`)
	cmdGluedRe         = regexp.MustCompile(`(?i)^(del|erase|rd|rmdir|copy|move|ren|rename|cd|chdir)(?:\.exe)?(?:/(?:-?[a-z]|[a-z]:[^\s/\\]*))+$`)
	shortTDriveRe      = regexp.MustCompile(`^-[A-Za-z]*t[A-Za-z]:[\\/]`)
	cmdSwitchRe        = regexp.MustCompile(`(?i)^/(?:-?[a-z]|[a-z]:[^\s/\\]*)$`)
	cmdLeadingSwitchRe = regexp.MustCompile(`(?i)^//?[a-z]`)
	cdPosixFlagRe      = regexp.MustCompile(`^-[LPe@]+$`)
	psOptionColonRe    = regexp.MustCompile(`(?s)^(-[A-Za-z][A-Za-z0-9_-]*):(.*)$`)
	drivePrefixRe      = regexp.MustCompile(`^[A-Za-z]:`)
	driveOnlyRe        = regexp.MustCompile(`^[A-Za-z]:$`)
	alnumRe            = regexp.MustCompile(`[a-z0-9]`)
	findPathStarRe     = regexp.MustCompile(`(?i)\*+(idd|\.ospec)([\\/]|$)`)
	cliCmdExtRe        = regexp.MustCompile(`\.(?:exe|cmd|bat)$`)

	pwshShells     = shellSet("pwsh", "powershell")
	pwshValuedOpts = shellSet(
		"-executionpolicy", "-ep", "-ex", "-windowstyle", "-w", "-workingdirectory", "-wd",
		"-configurationname", "-settingsfile", "-outputformat", "-of", "-inputformat", "-if", "-version", "-v",
	)
	cliDirCommands     = shellSet("cd", "chdir", "set-location", "sl", "pushd", "push-location", "popd", "pop-location")
	cliDeleteCommands  = shellSet("rm", "rmdir", "rd", "unlink", "del", "erase", "remove-item", "ri")
	cliCmdDelete       = shellSet("del", "erase", "rd", "rmdir")
	cliMoveCommands    = shellSet("mv", "move", "move-item", "mi")
	cliRenameCommands  = shellSet("ren", "rename", "rename-item", "rni")
	cliCopyCommands    = shellSet("cp", "copy", "copy-item", "ci", "install")
	cliGitGlobalValued = shellSet("-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix")
	psCommonValued     = shellSet(
		"-filter", "-include", "-exclude", "-stream", "-credential",
		"-erroraction", "-warningaction", "-informationaction", "-outvariable", "-errorvariable", "-ea", "-wa",
	)
	deleteValuedOpts   = shellSet("--pathspec-from-file")
	suffixValuedOpts   = shellSet("-S", "--suffix")
	renameValuedOpts   = shellSet("-e", "-E")
	copyValuedOpts     = shellSet("-S", "--suffix", "-fromsession", "-tosession")
	installValuedOpts  = shellSet("-g", "--group", "-m", "--mode", "-o", "--owner", "-S", "--suffix")
	teeValuedOpts      = shellSet("-variable", "-inputobject", "-encoding", "--output-error")
	touchValuedOpts    = shellSet("-d", "--date", "-r", "--reference", "-t", "--time")
	truncateValuedOpts = shellSet("-s", "--size", "-r", "--reference")
	psWriteValuedOpts  = shellSet("-value", "-encoding", "-delimiter", "-width", "-inputobject", "-itemtype", "-type", "-target")
)

func cliCommandName(name string) string {
	return cliCmdExtRe.ReplaceAllString(name, "")
}

func stripUnmatchedClosing(tok shellToken) string {
	value := tok.value
	if tok.literal {
		return value
	}
	if closes := subshellCloses(tok); closes > 0 {
		value = value[:len(value)-closes]
	}
	braces := strings.Count(value, "{") - strings.Count(value, "}")
	for braces < 0 && strings.HasSuffix(value, "}") {
		value = value[:len(value)-1]
		braces++
	}
	return value
}

// globMatchesSegment performs a linear-time glob match (*, ?, [...]) for a
// single path segment against a short ASCII literal target.
func globMatchesSegment(pattern, target string) bool {
	pat := []rune(pattern)
	tgt := []rune(target)
	dp := make([]bool, len(tgt)+1)
	dp[0] = true
	for i := 0; i < len(pat); i++ {
		ch := pat[i]
		next := make([]bool, len(tgt)+1)
		switch ch {
		case '*':
			seen := false
			for j := 0; j <= len(tgt); j++ {
				seen = seen || dp[j]
				next[j] = seen
			}
		case '?':
			for j := 0; j < len(tgt); j++ {
				if dp[j] {
					next[j+1] = true
				}
			}
		case '[':
			closeIdx := -1
			for m := i + 1; m < len(pat); m++ {
				if pat[m] == ']' {
					closeIdx = m
					break
				}
			}
			if closeIdx > i+1 {
				spec := pat[i+1 : closeIdx]
				negate := spec[0] == '!' || spec[0] == '^'
				body := spec
				if negate {
					body = spec[1:]
				}
				for j := 0; j < len(tgt); j++ {
					if !dp[j] {
						continue
					}
					c := tgt[j]
					hit := false
					for k := 0; k < len(body); k++ {
						if k+2 < len(body) && body[k+1] == '-' {
							if c >= body[k] && c <= body[k+2] {
								hit = true
							}
							k += 2
						} else if body[k] == c {
							hit = true
						}
					}
					if negate != hit {
						next[j+1] = true
					}
				}
				i = closeIdx
			} else {
				for j := 0; j < len(tgt); j++ {
					if dp[j] && tgt[j] == '[' {
						next[j+1] = true
					}
				}
			}
		default:
			for j := 0; j < len(tgt); j++ {
				if dp[j] && tgt[j] == ch {
					next[j+1] = true
				}
			}
		}
		dp = next
	}
	return dp[len(tgt)]
}

func segmentMatches(segment, literal string) bool {
	if segment == literal {
		return true
	}
	if !strings.ContainsAny(segment, "*?[") {
		return false
	}
	return globMatchesSegment(segment, literal)
}

// cleanSlashPath cleans a path lexically with `/` separators so Windows
// backslashes and `..` normalize identically on Linux and Windows.
func cleanSlashPath(raw string) string {
	slash := strings.ReplaceAll(raw, `\`, "/")
	prefix := ""
	rest := slash
	if drivePrefixRe.MatchString(slash) {
		prefix = slash[:2] + "/"
		rest = strings.TrimLeft(slash[2:], "/")
	} else if strings.HasPrefix(slash, "/") {
		prefix = "/"
		rest = slash[1:]
	}
	var parts []string
	for _, seg := range strings.Split(rest, "/") {
		if seg == "" || seg == "." {
			continue
		}
		if seg == ".." {
			if len(parts) > 0 && parts[len(parts)-1] != ".." {
				parts = parts[:len(parts)-1]
			} else if prefix == "" {
				parts = append(parts, "..")
			}
		} else {
			parts = append(parts, seg)
		}
	}
	return prefix + strings.Join(parts, "/")
}

func isAbsoluteSlashPath(raw string) bool {
	slash := strings.ReplaceAll(raw, `\`, "/")
	return strings.HasPrefix(slash, "/") || drivePrefixRe.MatchString(slash)
}

func resolveShellPath(base, raw string) string {
	if raw == "" {
		return ""
	}
	expanded := expandHome(raw)
	if isAbsoluteSlashPath(expanded) || base == "" {
		return cleanSlashPath(expanded)
	}
	return cleanSlashPath(strings.ReplaceAll(base, `\`, "/") + "/" + strings.ReplaceAll(expanded, `\`, "/"))
}

func pathBaseName(raw string) string {
	cleaned := strings.TrimRight(cleanSlashPath(raw), "/")
	base := cleaned
	if slash := strings.LastIndex(cleaned, "/"); slash >= 0 {
		base = cleaned[slash+1:]
	}
	if base == "" || base == "." || base == ".." || driveOnlyRe.MatchString(base) {
		return ""
	}
	return base
}

func pathDirName(resolved string) string {
	cleaned := strings.TrimRight(resolved, "/")
	slash := strings.LastIndex(cleaned, "/")
	if slash < 0 {
		return ""
	}
	if slash == 0 {
		return "/"
	}
	if slash == 2 && driveOnlyRe.MatchString(cleaned[:2]) {
		return cleaned[:3]
	}
	return cleaned[:slash]
}

func splitLowerSegments(filePath string) []string {
	var segments []string
	for _, seg := range pathSeparatorsRe.Split(strings.ToLower(filePath), -1) {
		if seg != "" {
			segments = append(segments, seg)
		}
	}
	return segments
}

// specificSegmentMatches matches `idd` or `.ospec` literally or via a specific
// glob containing at least one alphanumeric character (ignoring bare `*`/`.*`).
func specificSegmentMatches(segment, literal string) bool {
	return segment == literal || (alnumRe.MatchString(segment) && segmentMatches(segment, literal))
}

func isCLIOwnedShellPath(filePath string) bool {
	if filePath == "" {
		return false
	}
	segments := splitLowerSegments(filePath)
	for index, segment := range segments {
		after := len(segments) - index - 1
		if specificSegmentMatches(segment, "idd") {
			if after >= 1 && segmentMatches(segments[index+1], "archive") {
				return true
			}
			if after == 2 {
				leaf := segments[index+2]
				if cliStateFileRe.MatchString(leaf) ||
					segmentMatches(leaf, "state.yaml") ||
					segmentMatches(leaf, "state.yaml.bak") ||
					segmentMatches(leaf, "state.yaml.tmp") {
					return true
				}
			}
		} else if specificSegmentMatches(segment, ".ospec") {
			if after >= 1 && segmentMatches(segments[index+1], "review-receipts") {
				return true
			}
			if after == 1 && segmentMatches(segments[index+1], "turns") {
				return true
			}
		}
	}
	return false
}

func isCLIOwnedShellAncestor(filePath string) bool {
	if filePath == "" {
		return false
	}
	segments := splitLowerSegments(filePath)
	for index, segment := range segments {
		after := len(segments) - index - 1
		if specificSegmentMatches(segment, "idd") {
			if after == 0 {
				return segment == "idd" || !strings.Contains(segment, "*")
			}
			if after == 1 {
				child := segments[index+1]
				if !strings.Contains(child, ".") || segmentMatches(child, "archive") {
					return true
				}
			}
		} else if specificSegmentMatches(segment, ".ospec") && after == 0 {
			return segment == ".ospec" || !strings.Contains(segment, "*") || strings.HasPrefix(segment, ".osp")
		}
	}
	return false
}

func isCLIOwnedOrAncestor(filePath string) bool {
	return isCLIOwnedShellPath(filePath) || isCLIOwnedShellAncestor(filePath)
}

func expandCommaTargets(value string) []string {
	if !strings.Contains(value, ",") {
		return []string{value}
	}
	var parts []string
	for _, part := range strings.Split(value, ",") {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			parts = append(parts, trimmed)
		}
	}
	if len(parts) > 1 {
		return append([]string{value}, parts...)
	}
	if len(parts) == 1 {
		return parts
	}
	return []string{value}
}

type psOption struct {
	opt, value string
	hasValue   bool
}

func splitPsOption(word string) psOption {
	if match := psOptionColonRe.FindStringSubmatch(word); match != nil {
		return psOption{opt: strings.ToLower(match[1]), value: match[2], hasValue: true}
	}
	return psOption{opt: strings.ToLower(word)}
}

func consumePsValues(args []shellToken, index int, inlineValue string, hasInline bool, out *[]string) int {
	i := index
	val := inlineValue
	if !hasInline {
		if i+1 < len(args) {
			i++
			val = stripUnmatchedClosing(args[i])
		} else {
			val = ""
		}
	}
	if val != "" {
		*out = append(*out, val)
	}
	for strings.HasSuffix(val, ",") && i+1 < len(args) {
		i++
		val = stripUnmatchedClosing(args[i])
		if val != "" {
			*out = append(*out, val)
		}
	}
	return i
}

func checkTargets(targets []string, cwd string, match func(string) bool) bool {
	for _, raw := range targets {
		for _, part := range expandCommaTargets(raw) {
			if match(resolveShellPath(cwd, part)) {
				return true
			}
		}
	}
	return false
}

func splitDestAndSources(dest string, sources, positionals []string, singleIntoCwd bool, cwd string) (srcs, dests []string) {
	if dest != "" {
		return append(append([]string(nil), sources...), positionals...), []string{dest}
	}
	if len(sources) > 0 {
		return sources, positionals
	}
	if len(positionals) >= 2 {
		return positionals[:len(positionals)-1], []string{positionals[len(positionals)-1]}
	}
	if singleIntoCwd && len(positionals) == 1 {
		return positionals, []string{cwd}
	}
	return positionals, nil
}

func checkDestWrite(srcs, dests []string, cwd string, match func(string) bool) bool {
	for _, d := range dests {
		for _, dPart := range expandCommaTargets(d) {
			rd := resolveShellPath(cwd, dPart)
			if match(rd) {
				return true
			}
			for _, s := range srcs {
				for _, sPart := range expandCommaTargets(s) {
					if base := pathBaseName(sPart); base != "" && match(resolveShellPath(rd, base)) {
						return true
					}
				}
			}
		}
	}
	return false
}

type cmdArgSpec struct {
	cmdSwitches, targetDir, shortT, psPath, psFilePath, psNewName, psName bool
	cpFlags, shortCpCluster, installDir, psCommon, skipDash               bool
	valued                                                                map[string]bool
}

type parsedCmdArgs struct {
	paths, positionals    []string
	dest, newName, name   string
	recursive, installDir bool
}

func parseCommandArgs(args []shellToken, spec cmdArgSpec) parsedCmdArgs {
	var out parsedCmdArgs
	endOpts := false
	for i := 0; i < len(args); i++ {
		val := stripUnmatchedClosing(args[i])
		if !endOpts {
			if val == "--" {
				endOpts = true
				continue
			}
			if spec.cmdSwitches && cmdSwitchRe.MatchString(val) {
				continue
			}
			if spec.targetDir {
				if strings.HasPrefix(val, "--target-directory=") {
					out.dest = val[len("--target-directory="):]
					continue
				}
				if val == "--target-directory" {
					if i+1 < len(args) {
						i++
						out.dest = stripUnmatchedClosing(args[i])
					}
					continue
				}
			}
			if strings.HasPrefix(val, "-") && len(val) > 1 {
				ps := splitPsOption(val)
				if spec.targetDir && ps.opt == "-destination" {
					if ps.hasValue {
						out.dest = ps.value
					} else if i+1 < len(args) {
						i++
						out.dest = stripUnmatchedClosing(args[i])
					}
					continue
				}
				if spec.psPath && (ps.opt == "-path" || ps.opt == "-literalpath" || ps.opt == "-lp") {
					i = consumePsValues(args, i, ps.value, ps.hasValue, &out.paths)
					continue
				}
				if spec.psFilePath && ps.opt == "-filepath" {
					i = consumePsValues(args, i, ps.value, ps.hasValue, &out.paths)
					continue
				}
				if spec.psNewName && ps.opt == "-newname" {
					if ps.hasValue {
						out.newName = ps.value
					} else if i+1 < len(args) {
						i++
						out.newName = stripUnmatchedClosing(args[i])
					}
					continue
				}
				if spec.psName && ps.opt == "-name" {
					if ps.hasValue {
						out.name = ps.value
					} else if i+1 < len(args) {
						i++
						out.name = stripUnmatchedClosing(args[i])
					}
					continue
				}
				if spec.cpFlags && (ps.opt == "--recursive" || ps.opt == "--archive" || ps.opt == "-recurse") {
					out.recursive = true
					continue
				}
				if spec.installDir && val == "--directory" {
					out.installDir = true
					continue
				}
				if spec.shortT && !strings.HasPrefix(val, "--") && (!ps.hasValue || shortTDriveRe.MatchString(val)) && !psCommonValued[ps.opt] &&
					ps.opt != "-whatif" && ps.opt != "-confirm" && ps.opt != "-passthru" && ps.opt != "-container" {
					for k := 1; k < len(val); k++ {
						ch := val[k]
						if spec.shortCpCluster && (ch == 'r' || ch == 'R' || ch == 'a') {
							out.recursive = true
						}
						if spec.installDir && ch == 'd' {
							out.installDir = true
						}
						if spec.valued != nil && spec.valued["-"+string(ch)] {
							if k == len(val)-1 {
								i++
							}
							break
						}
						if ch == 't' {
							if k < len(val)-1 {
								out.dest = val[k+1:]
							} else if i+1 < len(args) {
								i++
								out.dest = stripUnmatchedClosing(args[i])
							}
							break
						}
					}
					continue
				}
				isValued := (spec.valued != nil && (spec.valued[val] || (len(ps.opt) > 2 && spec.valued[ps.opt]))) ||
					(spec.psCommon && psCommonValued[ps.opt])
				if isValued && !ps.hasValue && !strings.Contains(val, "=") {
					i++
				}
				continue
			}
		}
		if val != "" && (!spec.skipDash || val != "-") {
			out.positionals = append(out.positionals, val)
		}
	}
	return out
}

func evalDelete(name string, args []shellToken, cwd string) bool {
	p := parseCommandArgs(args, cmdArgSpec{cmdSwitches: cliCmdDelete[name], psPath: true, psCommon: true, valued: deleteValuedOpts})
	return checkTargets(append(p.paths, p.positionals...), cwd, isCLIOwnedOrAncestor)
}

func evalMove(name string, args []shellToken, cwd string) bool {
	p := parseCommandArgs(args, cmdArgSpec{cmdSwitches: name == "move", targetDir: true, shortT: name == "mv", psPath: true, psCommon: true, valued: suffixValuedOpts})
	srcs, dests := splitDestAndSources(p.dest, p.paths, p.positionals, false, cwd)
	return checkTargets(srcs, cwd, isCLIOwnedOrAncestor) || checkDestWrite(srcs, dests, cwd, isCLIOwnedOrAncestor)
}

func evalRename(name string, args []shellToken, cwd string) bool {
	p := parseCommandArgs(args, cmdArgSpec{cmdSwitches: name == "ren" || name == "rename", psPath: true, psNewName: true, psCommon: true, valued: renameValuedOpts})
	if len(p.paths) > 0 || p.newName != "" {
		srcs := p.paths
		pos := p.positionals
		if len(srcs) == 0 && len(pos) > 0 {
			srcs = pos[:1]
			pos = pos[1:]
		}
		next := p.newName
		if next == "" && len(pos) > 0 {
			next = pos[0]
		}
		for _, s := range srcs {
			for _, part := range expandCommaTargets(s) {
				rs := resolveShellPath(cwd, part)
				if isCLIOwnedOrAncestor(rs) {
					return true
				}
				if next != "" && (isCLIOwnedOrAncestor(resolveShellPath(pathDirName(rs), next)) || isCLIOwnedOrAncestor(resolveShellPath(cwd, next))) {
					return true
				}
			}
		}
		return false
	}
	if len(p.positionals) == 2 {
		rs := resolveShellPath(cwd, p.positionals[0])
		return isCLIOwnedOrAncestor(rs) ||
			isCLIOwnedOrAncestor(resolveShellPath(pathDirName(rs), p.positionals[1])) ||
			isCLIOwnedOrAncestor(resolveShellPath(cwd, p.positionals[1]))
	}
	return checkTargets(p.positionals, cwd, isCLIOwnedOrAncestor)
}

func evalCopy(name string, args []shellToken, cwd string) bool {
	valued := copyValuedOpts
	if name == "install" {
		valued = installValuedOpts
	}
	p := parseCommandArgs(args, cmdArgSpec{
		cmdSwitches: name == "copy", targetDir: true, shortT: name == "cp" || name == "install",
		psPath: true, psCommon: true, cpFlags: name != "install", shortCpCluster: name == "cp",
		installDir: name == "install", valued: valued,
	})
	if p.installDir {
		return checkTargets(p.positionals, cwd, isCLIOwnedShellPath)
	}
	srcs, dests := splitDestAndSources(p.dest, p.paths, p.positionals, name == "copy", cwd)
	match := isCLIOwnedShellPath
	if p.recursive {
		match = isCLIOwnedOrAncestor
	}
	return checkDestWrite(srcs, dests, cwd, match)
}

func evalLn(args []shellToken, cwd string) bool {
	p := parseCommandArgs(args, cmdArgSpec{targetDir: true, shortT: true, valued: suffixValuedOpts})
	srcs, dests := splitDestAndSources(p.dest, nil, p.positionals, true, cwd)
	return checkDestWrite(srcs, dests, cwd, isCLIOwnedOrAncestor)
}

func evalSed(args []shellToken, cwd string) bool {
	inPlace, inPlaceNext, hasScriptOpt, endOpts := false, false, false, false
	var operands []string
	for i := 0; i < len(args); i++ {
		val := stripUnmatchedClosing(args[i])
		if endOpts {
			operands = append(operands, val)
			continue
		}
		if inPlaceNext {
			inPlaceNext = false
			if val == "" {
				continue
			}
			if !strings.HasPrefix(val, "-") && strings.HasPrefix(val, ".") && !strings.ContainsAny(val, `/\`) && i+2 < len(args) {
				continue
			}
		}
		if val == "--" {
			endOpts = true
			continue
		}
		if val == "--in-place" || strings.HasPrefix(val, "--in-place=") {
			inPlace = true
			continue
		}
		if val == "--expression" || val == "--file" {
			hasScriptOpt = true
			i++
			continue
		}
		if strings.HasPrefix(val, "--expression=") || strings.HasPrefix(val, "--file=") {
			hasScriptOpt = true
			continue
		}
		if strings.HasPrefix(val, "--") {
			continue
		}
		if strings.HasPrefix(val, "-") && len(val) > 1 {
			for k := 1; k < len(val); k++ {
				ch := val[k]
				if ch == 'e' || ch == 'f' {
					hasScriptOpt = true
					if k == len(val)-1 {
						i++
					}
					break
				}
				if ch == 'i' {
					inPlace = true
					if k == len(val)-1 {
						inPlaceNext = true
					}
					break
				}
			}
			continue
		}
		operands = append(operands, val)
	}
	if !inPlace {
		return false
	}
	files := operands
	if !hasScriptOpt {
		if len(operands) > 1 {
			files = operands[1:]
		} else {
			files = nil
		}
	}
	for _, file := range files {
		if file != "" && isCLIOwnedShellPath(resolveShellPath(cwd, file)) {
			return true
		}
	}
	return false
}

func evalTee(args []shellToken, cwd string) bool {
	p := parseCommandArgs(args, cmdArgSpec{psPath: true, psFilePath: true, psCommon: true, skipDash: true, valued: teeValuedOpts})
	var targets []string
	for _, t := range append(p.paths, p.positionals...) {
		if t != "-" {
			targets = append(targets, t)
		}
	}
	return checkTargets(targets, cwd, isCLIOwnedShellPath)
}

func evalTouchOrTruncate(name string, args []shellToken, cwd string) bool {
	valued := truncateValuedOpts
	if name == "touch" {
		valued = touchValuedOpts
	}
	p := parseCommandArgs(args, cmdArgSpec{valued: valued})
	return checkTargets(p.positionals, cwd, isCLIOwnedShellPath)
}

func evalDd(args []shellToken, cwd string) bool {
	for _, arg := range args {
		val := stripUnmatchedClosing(arg)
		if len(val) > 3 && strings.ToLower(val[:3]) == "of=" {
			if isCLIOwnedShellPath(resolveShellPath(cwd, val[3:])) {
				return true
			}
		}
	}
	return false
}

func evalGit(args []shellToken, cwd string) bool {
	gitCwd := cwd
	i := 0
	for i < len(args) {
		val := stripUnmatchedClosing(args[i])
		if !strings.HasPrefix(val, "-") {
			break
		}
		if val == "-C" || val == "--work-tree" {
			if i+1 < len(args) {
				gitCwd = resolveShellPath(gitCwd, stripUnmatchedClosing(args[i+1]))
			}
			i += 2
			continue
		}
		if strings.HasPrefix(val, "--work-tree=") {
			gitCwd = resolveShellPath(gitCwd, val[len("--work-tree="):])
			i++
			continue
		}
		if strings.HasPrefix(val, "-C") && len(val) > 2 {
			gitCwd = resolveShellPath(gitCwd, val[2:])
			i++
			continue
		}
		if cliGitGlobalValued[val] {
			i += 2
			continue
		}
		i++
	}
	if i >= len(args) {
		return false
	}
	sub := strings.ToLower(stripUnmatchedClosing(args[i]))
	rest := args[i+1:]
	if sub == "rm" {
		return evalDelete("rm", rest, gitCwd)
	}
	if sub == "mv" {
		return evalMove("mv", rest, gitCwd)
	}
	return false
}

func evalFind(args []shellToken, cwd string, depth int) bool {
	var startPaths []string
	i := 0
	for i < len(args) {
		val := stripUnmatchedClosing(args[i])
		if val == "-H" || val == "-L" || val == "-P" || strings.HasPrefix(val, "-O") {
			i++
			continue
		}
		if val == "-D" {
			i += 2
			continue
		}
		break
	}
	for i < len(args) {
		val := stripUnmatchedClosing(args[i])
		if val == "" || strings.HasPrefix(val, "-") || val == "(" || val == ")" || val == "!" || val == "," {
			break
		}
		startPaths = append(startPaths, val)
		i++
	}
	if len(startPaths) == 0 {
		startPaths = []string{"."}
	}
	type findExec struct {
		tokens  []shellToken
		execDir bool
	}
	hasDelete := false
	var pathFilters []string
	var execCalls []findExec
	for ; i < len(args); i++ {
		val := stripUnmatchedClosing(args[i])
		if val == "-delete" {
			hasDelete = true
			continue
		}
		if (val == "-path" || val == "-ipath" || val == "-wholename" || val == "-iwholename") && i+1 < len(args) {
			i++
			pathFilters = append(pathFilters, stripUnmatchedClosing(args[i]))
			continue
		}
		if (val == "-exec" || val == "-execdir" || val == "-ok" || val == "-okdir") && i+1 < len(args) {
			execDir := val == "-execdir" || val == "-okdir"
			var execTokens []shellToken
			for i+1 < len(args) {
				i++
				if args[i].value == ";" || args[i].value == "+" {
					break
				}
				execTokens = append(execTokens, args[i])
			}
			if len(execTokens) > 0 {
				execCalls = append(execCalls, findExec{tokens: execTokens, execDir: execDir})
			}
		}
	}
	normalizedFilters := make([]string, len(pathFilters))
	for k, f := range pathFilters {
		normalizedFilters[k] = findPathStarRe.ReplaceAllString(f, "/$1$2")
	}
	for _, call := range execCalls {
		if evalTokenCommand(call.tokens, cwd, depth) {
			return true
		}
		candidates := append(append([]string(nil), startPaths...), normalizedFilters...)
		for _, p := range candidates {
			rp := resolveShellPath(cwd, p)
			reps := []string{p}
			execCwd := cwd
			if call.execDir {
				reps = []string{".", "*"}
				execCwd = rp
			} else if isCLIOwnedShellAncestor(rp) {
				reps = []string{p, p + "/*"}
			}
			for _, rep := range reps {
				sub := make([]shellToken, len(call.tokens))
				for k, tok := range call.tokens {
					if strings.Contains(tok.value, "{}") {
						tok.value = strings.ReplaceAll(tok.value, "{}", rep)
					}
					sub[k] = tok
				}
				if evalTokenCommand(sub, execCwd, depth) {
					return true
				}
			}
		}
	}
	if !hasDelete {
		return false
	}
	for _, p := range startPaths {
		if isCLIOwnedOrAncestor(resolveShellPath(cwd, p)) {
			return true
		}
	}
	for _, f := range normalizedFilters {
		if isCLIOwnedOrAncestor(resolveShellPath(cwd, f)) {
			return true
		}
	}
	return false
}

func evalPsWrite(name string, args []shellToken, cwd string) bool {
	p := parseCommandArgs(args, cmdArgSpec{
		psPath: true, psFilePath: name == "out-file", psName: name == "new-item" || name == "ni",
		psCommon: true, valued: psWriteValuedOpts,
	})
	targets := p.paths
	if len(targets) == 0 && len(p.positionals) > 0 {
		if name == "clear-content" || name == "clc" {
			targets = p.positionals
		} else {
			targets = p.positionals[:1]
		}
	}
	if p.name != "" {
		if len(targets) == 0 {
			return isCLIOwnedShellPath(resolveShellPath(cwd, p.name))
		}
		for _, raw := range targets {
			for _, part := range expandCommaTargets(raw) {
				rp := resolveShellPath(cwd, part)
				if isCLIOwnedShellPath(rp) || isCLIOwnedShellPath(resolveShellPath(rp, p.name)) {
					return true
				}
			}
		}
		return false
	}
	return checkTargets(targets, cwd, isCLIOwnedShellPath)
}

func evalTokenCommand(tokens []shellToken, cwd string, depth int) bool {
	wrapper, wrapperChdir := "", ""
	wrapperValue, wrapperChdirNext, split := false, false, false
	operands := 0
	for i := 0; i < len(tokens); i++ {
		tok := tokens[i]
		if wrapperValue {
			if wrapperChdirNext {
				wrapperChdir = tok.value
				wrapperChdirNext = false
			}
			wrapperValue = false
			continue
		}
		if wrapper == "env" {
			value, found := tok.value, split
			if !found {
				if match := shellSplitStringRe.FindStringSubmatch(tok.value); match != nil {
					value, found = match[1], true
				}
			}
			if found {
				split = value == ""
				if !split {
					rest := append(shellTokensWith(value, true), tokens[i+1:]...)
					tokens = append(append([]shellToken(nil), tokens[:i+1]...), rest...)
				}
				continue
			}
		}
		if strings.HasPrefix(tok.value, "-") {
			if (wrapper == "env" || wrapper == "sudo" || wrapper == "doas") && strings.HasPrefix(tok.value, "--chdir=") {
				wrapperChdir = tok.value[len("--chdir="):]
				continue
			}
			if wrapper == "env" && strings.HasPrefix(tok.value, "-C") && len(tok.value) > 2 {
				wrapperChdir = tok.value[2:]
				continue
			}
			if (wrapper == "sudo" || wrapper == "doas") && strings.HasPrefix(tok.value, "-D") && len(tok.value) > 2 {
				wrapperChdir = tok.value[2:]
				continue
			}
			if chdir, vNext, cNext, ok := parseWrapperCluster(wrapper, tok.value); ok {
				if chdir != "" {
					wrapperChdir = chdir
				}
				wrapperValue, wrapperChdirNext = vNext, cNext
				continue
			}
			wrapperValue = shellWrapperValueOptions[wrapper][tok.value]
			wrapperChdirNext = wrapperValue && ((wrapper == "env" && (tok.value == "-C" || tok.value == "--chdir")) ||
				((wrapper == "sudo" || wrapper == "doas") && (tok.value == "-D" || tok.value == "--chdir")))
			continue
		}
		if operands > 0 {
			operands--
			continue
		}
		if shellAssignmentRe.MatchString(tok.value) {
			continue
		}
		candidate := cliCommandName(shellCommandName(tok.value))
		if shellWrappers[candidate] {
			wrapper = candidate
			operands = shellWrapperOperands[candidate]
			continue
		}
		if candidate == "" {
			continue
		}
		cmdCwd := cwd
		if wrapperChdir != "" {
			cmdCwd = resolveShellPath(cwd, wrapperChdir)
		}
		return commandMutatesCLIOwned(candidate, tokens[i+1:], cmdCwd, depth)
	}
	return false
}

func evalNestedShell(name string, args []shellToken, cwd string, depth int) bool {
	if depth >= shellMaxNesting {
		return false
	}
	if shellShells[name] {
		for i := 0; i < len(args); i++ {
			val := stripUnmatchedClosing(args[i])
			if val == "--rcfile" || val == "--init-file" {
				i++
				continue
			}
			if posixShortFlagRe.MatchString(val) {
				opts := strings.Count(val, "o") + strings.Count(val, "O")
				if val[0] == '-' && strings.ContainsRune(val, 'c') {
					next := i + 1 + opts
					if next < len(args) && args[next].value == "--" {
						next++
					}
					return next < len(args) && shellWritesCLIOwnedIn(args[next].value, cwd, depth+1)
				}
				i += opts
				continue
			}
			if val == "--" || !strings.HasPrefix(val, "--") {
				return false
			}
		}
		return false
	}
	if pwshShells[name] {
		psCwd := cwd
		for i := 0; i < len(args); i++ {
			val := stripUnmatchedClosing(args[i])
			if !strings.HasPrefix(val, "-") {
				return false
			}
			ps := splitPsOption(val)
			if ps.opt == "-workingdirectory" || ps.opt == "-wd" {
				dir := ps.value
				if !ps.hasValue && i+1 < len(args) {
					i++
					dir = stripUnmatchedClosing(args[i])
				}
				if dir != "" {
					psCwd = resolveShellPath(psCwd, dir)
				}
				continue
			}
			if pwshCodeOptRe.MatchString(ps.opt) {
				if ps.hasValue {
					return shellWritesCLIOwnedIn(ps.value, psCwd, depth+1)
				}
				rest := args[i+1:]
				if len(rest) == 1 {
					return shellWritesCLIOwnedIn(rest[0].value, psCwd, depth+1)
				}
				if len(rest) > 1 {
					return shellWritesCLIOwnedIn(rest[0].value, psCwd, depth+1) || evalTokenCommand(rest, psCwd, depth+1)
				}
				return false
			}
			if pwshValuedOpts[ps.opt] && !ps.hasValue {
				i++
			}
		}
		return false
	}
	if name == "cmd" {
		for i := 0; i < len(args); i++ {
			val := stripUnmatchedClosing(args[i])
			if match := cmdCodeOptRe.FindStringSubmatch(val); match != nil {
				inline := match[1]
				rest := args[i+1:]
				if inline != "" {
					if shellWritesCLIOwnedIn(inline, cwd, depth+1) {
						return true
					}
					if len(rest) > 0 {
						tok := args[i]
						tok.value = inline
						return evalTokenCommand(append([]shellToken{tok}, rest...), cwd, depth+1)
					}
					return false
				}
				if len(rest) == 1 {
					return shellWritesCLIOwnedIn(rest[0].value, cwd, depth+1)
				}
				if len(rest) > 1 {
					return shellWritesCLIOwnedIn(rest[0].value, cwd, depth+1) || evalTokenCommand(rest, cwd, depth+1)
				}
				return false
			}
			if cmdLeadingSwitchRe.MatchString(val) {
				continue
			}
			return false
		}
	}
	return false
}

func commandMutatesCLIOwned(name string, args []shellToken, cmdCwd string, depth int) bool {
	if shellShells[name] || pwshShells[name] || name == "cmd" {
		return evalNestedShell(name, args, cmdCwd, depth)
	}
	if cliDeleteCommands[name] {
		return evalDelete(name, args, cmdCwd)
	}
	if cliMoveCommands[name] {
		return evalMove(name, args, cmdCwd)
	}
	if cliRenameCommands[name] {
		return evalRename(name, args, cmdCwd)
	}
	if cliCopyCommands[name] {
		return evalCopy(name, args, cmdCwd)
	}
	switch name {
	case "ln":
		return evalLn(args, cmdCwd)
	case "sed":
		return evalSed(args, cmdCwd)
	case "tee", "tee-object":
		return evalTee(args, cmdCwd)
	case "touch", "truncate":
		return evalTouchOrTruncate(name, args, cmdCwd)
	case "dd":
		return evalDd(args, cmdCwd)
	case "git":
		return evalGit(args, cmdCwd)
	case "find":
		return evalFind(args, cmdCwd, depth)
	case "set-content", "sc", "add-content", "ac", "out-file", "clear-content", "clc", "new-item", "ni":
		return evalPsWrite(name, args, cmdCwd)
	}
	return false
}

func applyDirChange(name string, args []shellToken, cwd string, dirStack *[]string) string {
	if name == "popd" || name == "pop-location" {
		if len(*dirStack) > 0 {
			top := (*dirStack)[len(*dirStack)-1]
			*dirStack = (*dirStack)[:len(*dirStack)-1]
			return top
		}
		return ""
	}
	var target *shellToken
	endOpts := false
	for i := 0; i < len(args); i++ {
		val := stripUnmatchedClosing(args[i])
		if !endOpts {
			if val == "--" {
				endOpts = true
				continue
			}
			if strings.EqualFold(val, "/d") || cdPosixFlagRe.MatchString(val) {
				continue
			}
			if strings.HasPrefix(val, "-") && len(val) > 1 {
				ps := splitPsOption(val)
				if ps.opt == "-path" || ps.opt == "-literalpath" || ps.opt == "-lp" {
					if ps.hasValue {
						t := shellToken{value: ps.value, literal: args[i].literal}
						target = &t
					} else if i+1 < len(args) {
						i++
						t := shellToken{value: stripUnmatchedClosing(args[i]), literal: args[i].literal}
						target = &t
					}
					continue
				}
				if psCommonValued[ps.opt] && !ps.hasValue {
					i++
				}
				continue
			}
		}
		if target == nil {
			t := shellToken{value: val, literal: args[i].literal}
			target = &t
		} else {
			return ""
		}
	}
	if name == "pushd" || name == "push-location" {
		*dirStack = append(*dirStack, cwd)
	}
	if target == nil {
		if name == "cd" {
			return resolveShellPath("", "~")
		}
		return ""
	}
	if !target.literal || target.value == "" || target.value == "-" {
		return ""
	}
	return resolveShellPath(cwd, target.value)
}

func shellWritesCLIOwnedIn(command, workspace string, depth int) bool {
	cwd := ""
	if workspace != "" {
		cwd = cleanSlashPath(workspace)
	}
	type subshellFrame struct {
		cwd      string
		dirDepth int
	}
	type cwdEntry struct {
		offset int
		cwd    string
	}
	type pendingCmd struct {
		name, chdir string
		args        []shellToken
		pos         int
	}
	var dirStack []string
	var subshellStack []subshellFrame
	cwdHistory := []cwdEntry{{offset: -1, cwd: cwd}}
	found := false
	var current *pendingCmd

	flushCommand := func() {
		if current == nil || found {
			current = nil
			return
		}
		cmd := current
		current = nil
		if cliDirCommands[cmd.name] {
			cwd = applyDirChange(cmd.name, cmd.args, cwd, &dirStack)
			cwdHistory = append(cwdHistory, cwdEntry{offset: cmd.pos, cwd: cwd})
			return
		}
		cmdCwd := cwd
		if cmd.chdir != "" {
			cmdCwd = resolveShellPath(cwd, cmd.chdir)
		}
		if commandMutatesCLIOwned(cmd.name, cmd.args, cmdCwd, depth) {
			found = true
		}
	}

	walkShellCommands(command, shellVisitor{
		input: func(shellToken) {},
		output: func(tok shellToken) {
			if found {
				return
			}
			if target := stripUnmatchedClosing(tok); target != "" && isCLIOwnedShellPath(resolveShellPath(cwd, target)) {
				found = true
			}
		},
		openSubshell: func(count int) {
			for k := 0; k < count; k++ {
				subshellStack = append(subshellStack, subshellFrame{cwd: cwd, dirDepth: len(dirStack)})
			}
		},
		closeSubshell: func(count int, pos int) {
			flushCommand()
			for k := 0; k < count; k++ {
				if len(subshellStack) > 0 {
					saved := subshellStack[len(subshellStack)-1]
					subshellStack = subshellStack[:len(subshellStack)-1]
					cwd = saved.cwd
					if saved.dirDepth < len(dirStack) {
						dirStack = dirStack[:saved.dirDepth]
					}
					cwdHistory = append(cwdHistory, cwdEntry{offset: pos, cwd: cwd})
				}
			}
		},
		commandChdir: func(name string, tok shellToken, chdir string) {
			flushCommand()
			current = &pendingCmd{name: cliCommandName(name), chdir: chdir, pos: tok.pos}
		},
		word: func(_ string, tok shellToken) {
			if current != nil {
				current.args = append(current.args, tok)
			}
		},
		end: func(string) {
			flushCommand()
		},
	})

	if found {
		return true
	}
	if depth < shellMaxNesting {
		for _, sub := range shellSubstitutionsWithOffsets(command) {
			subCwd := cwdHistory[0].cwd
			for _, entry := range cwdHistory {
				if entry.offset < sub.offset {
					subCwd = entry.cwd
				} else {
					break
				}
			}
			if shellWritesCLIOwnedIn(sub.body, subCwd, depth+1) {
				return true
			}
		}
	}
	return false
}

// shellWritesCLIOwned reports whether a shell command writes, moves or deletes
// a file the ospec CLI owns (idd/<id>/state.yaml, idd/archive/**,
// .ospec/review-receipts/**, .ospec/turns) or deletes/moves an ancestor
// directory (idd, idd/<id>, .ospec).
func shellWritesCLIOwned(command, workspace string) bool {
	if command == "" {
		return false
	}
	if workspace == "" {
		if wd, err := os.Getwd(); err == nil {
			workspace = wd
		}
	}
	return shellWritesCLIOwnedIn(command, workspace, 0)
}
