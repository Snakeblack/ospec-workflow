// pre-tool-use hook handler.
// Ports evaluateToolUse and extractCommands
// from scripts/hooks/pre-tool-use.js.  Uses internal/rules for DENY/ASK logic.
package hooks

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"syscall"

	"github.com/snakeblack/ospec-workflow/internal/rules"
)

// gitCommitPatternRE matches "git commit" in any command string.
var gitCommitPatternRE = regexp.MustCompile(`(?i)\bgit\s+commit\b`)

// forbiddenAttributionRE matches forbidden AI/model attribution: a `*-by:`
// trailer that names an AI or coding tool, a "generated with/by <tool>" phrase
// (English or Spanish, the tool within three words), or 🤖. Naming an agent is
// not attribution, so `fix(claude): …` or a human Co-Authored-By pass. Must
// stay byte-for-byte equivalent to FORBIDDEN_ATTRIBUTION_RE in
// scripts/hooks/pre-tool-use.js (and rules/no-model-attribution.instructions.md).
// Tool names are anchored at word boundaries so ordinary words that merely
// contain one (coherente/cohere, bombardeo/bard, llaman/llama) never fire.
var forbiddenAttributionRE = regexp.MustCompile(
	`(?im)^[ \t]*[\w-]+-by:.*\b(?:claude|anthropic|opus|sonnet|haiku|fable|gpt|chatgpt|openai|codex|copilot|gemini|bard|llama|mistral|cohere|antigravity|agy|cursor|windsurf|kiro|opencode|qwen|deepseek|grok|devin|aider|cline|junie|amp)\b|\b(?:generated|written|created|made|built|authored|assisted|powered|produced|generad[oa]s?|escrit[oa]s?|cread[oa]s?|hech[oa]s?|asistid[oa]s?|producid[oa]s?)\s+(?:with|by|using|con|por)\W+(?:\w+\W+){0,3}?(?:claude|anthropic|opus|sonnet|haiku|fable|gpt|chatgpt|openai|codex|copilot|gemini|bard|llama|mistral|cohere|antigravity|agy|cursor|windsurf|kiro|opencode|qwen|deepseek|grok|devin|aider|cline|junie|amp)\b|🤖`,
)

const attributionReason = "Bloqueado: el commit o la PR atribuye el trabajo a una IA o herramienta (trailer *-by: que la nombra, «generated with/by …» o 🤖). Nombrar un agente sí está permitido: quita solo la atribución. Consulta rules/no-model-attribution.instructions.md."

// The guard reads a message before the command runs, so a body another command
// of the same line generates cannot be checked: it goes in an earlier call.
const generatedMessageHint = "Si otra orden genera el texto, haz que lo escriba en un fichero en una llamada anterior y pasa después ese fichero por su ruta literal (-F <fichero> o --body-file <fichero>)."

func unreadableStdinReason(program string) string {
	return "Bloqueado: el mensaje llega por stdin desde `" + program + "`, cuya salida el guard no puede leer para comprobar que el commit o la PR no atribuye el trabajo a una IA o herramienta. Pasa el texto en la propia orden: -m o --body, o -F - / --body-file - con un heredoc. " + generatedMessageHint
}

// Programs piped into a message read from stdin: file readers, whose files are
// read (with the options that take a value), and printers, whose text is the
// command's own.
var (
	readerCountOptions   = map[string]bool{"-n": true, "-c": true, "--lines": true, "--bytes": true}
	readerContentOptions = map[string]bool{"-encoding": true, "-totalcount": true, "-tail": true, "-readcount": true}
	fileReaders          = map[string]map[string]bool{
		"cat": {}, "tac": {}, "type": {},
		"head": readerCountOptions, "tail": readerCountOptions,
		"get-content": readerContentOptions, "gc": readerContentOptions,
	}
	printers = map[string]bool{"echo": true, "printf": true}
)

func unreadableMessageReason(file string) string {
	return "Bloqueado: no se pudo leer `" + file + "` para comprobar que el commit o la PR no atribuye el trabajo a una IA o herramienta (no existe, no es un fichero, supera 1 MiB o depende de una variable). Pasa el texto en la propia orden: -m o --body, o -F - / --body-file - con un heredoc. " + generatedMessageHint
}

// What may come before the program of a simple command (mirrors
// pre-tool-use.js): environment assignments and reserved words or groups,
// which the program follows, and wrappers, whose options and values end at the
// first git, gh or shell word.
var (
	attributionPrefilterRE = regexp.MustCompile(`(?i)\b(?:git|gh)\b`)
	envAssignmentRE        = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*=`)
	reservedWords          = map[string]bool{"if": true, "then": true, "elif": true, "else": true, "do": true, "while": true, "until": true, "!": true, "{": true, "(": true}
	commandWrappers        = map[string]bool{"env": true, "command": true, "exec": true, "sudo": true, "doas": true, "nohup": true, "time": true, "timeout": true, "nice": true, "ionice": true, "stdbuf": true, "xargs": true}
	shellPrograms          = map[string]bool{"sh": true, "bash": true, "zsh": true, "dash": true, "ksh": true}
	directoryCommands      = map[string]bool{"cd": true, "pushd": true, "popd": true}
	// git options before the subcommand that take the next word (-C moves the directory).
	gitValueOptions   = map[string]bool{"-c": true, "--git-dir": true, "--work-tree": true, "--namespace": true, "--config-env": true, "--super-prefix": true}
	ghPRValueOptions  = map[string]bool{"-R": true, "--repo": true}
	stdinMessageFiles = map[string]bool{"-": true, "/dev/stdin": true}
	// A command line that only mentions one of those commands, wherever it
	// sits, still has its text checked (decision 1a of attribution-guard-gaps).
	messageCommandMentionRE = regexp.MustCompile(`(?is)\bgit\b.*?\b(?:commit|merge)\b|\bgh\b.*?\bpr\b.*?\b(?:create|new|edit|comment|review|merge|close|reopen)\b`)
	// Every quoted string, read apart from the tokenizer.
	quotedStringRE  = regexp.MustCompile(`"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'`)
	cdOptionRE      = regexp.MustCompile(`^-[LPe@]+$`)
	shellOptionRE   = regexp.MustCompile(`^-[A-Za-z]+$`)
	programPrefixRE = regexp.MustCompile(`^[\\$({]+`)
	trailingParenRE = regexp.MustCompile(`\)+$`)
	digitsRE        = regexp.MustCompile(`^[0-9]+$`)
	// printf, echo -e and $'…' escapes: \n, \t, \r, \xHH, \uHHHH, \UHHHHHHHH, \NNN.
	escapeRE        = regexp.MustCompile(`\\(?:x([0-9A-Fa-f]{1,2})|u([0-9A-Fa-f]{1,4})|U([0-9A-Fa-f]{1,8})|0?([0-7]{1,3})|([ntr]))`)
	backslashRE     = regexp.MustCompile(`\\([\s\S])`)
	trailerEqualsRE = regexp.MustCompile(`(?im)^([ \t]*[\w-]+-by)[ \t]*=`)
	maxShellDepth   = 2
)

// messageOptions names the options of a command whose value is message text
// (skipped when looking for a file) and those whose value names the file that
// holds the message (attribution-guard-gaps). git takes a unique abbreviation of a long option
// (`--fil`), gh does not.
type messageOptions struct {
	text, short, long []string
	abbreviate        bool
}

var ghPRMessage = messageOptions{
	text:  []string{"-t", "--title", "-b", "--body", "--subject", "-R", "--repo"},
	short: []string{"-F", "-T"},
	long:  []string{"--body-file", "--template"},
}

// messageCommands mirrors MESSAGE_COMMANDS in pre-tool-use.js: the commands
// whose text carries a commit message or a pull request's title, body or
// comment.
var messageCommands = map[string]messageOptions{
	"git commit":    {text: []string{"-m", "--message", "-c", "-C", "--reuse-message", "--reedit-message"}, short: []string{"-F", "-t"}, long: []string{"--file", "--template"}, abbreviate: true},
	"git merge":     {text: []string{"-m", "--message"}, short: []string{"-F"}, long: []string{"--file"}, abbreviate: true},
	"gh pr create":  ghPRMessage,
	"gh pr new":     ghPRMessage,
	"gh pr edit":    ghPRMessage,
	"gh pr comment": ghPRMessage,
	"gh pr review":  ghPRMessage,
	"gh pr merge":   ghPRMessage,
	// Closing or reopening a pull request posts its -c/--comment.
	"gh pr close":  {text: []string{"-c", "--comment"}},
	"gh pr reopen": {text: []string{"-c", "--comment"}},
}

// messageTarget is a message command, its words after the subcommand and the
// directory git reads its files from ("" when it cannot be told).
type messageTarget struct {
	messageOptions
	args []shellToken
	cwd  string
	// What feeds a message read from stdin: the files of its `<`, a heredoc or
	// here-string, or the simple command piped into it, from the shell's
	// directory.
	shellCwd  string
	inputs    []shellToken
	stdinText bool
	feeder    *pipedCommand
}

// pipedCommand is a simple command with the shell's directory where it runs
// and what feeds its stdin: its `<` files, a heredoc or here-string, or the
// command piped into it.
type pipedCommand struct {
	source    *stdinSource // Resolved in the enclosing shell or group.
	program   string
	args      []shellToken
	cwd       string
	inputs    []shellToken
	stdinText bool
	feeder    *pipedCommand
}

// segment is a simple command of a command line: its words, the files its `<`
// redirections read, whether a heredoc or a here-string feeds it, and whether
// a pipe (`|` or `|&`, also broken by a line) feeds it the previous one.
type segment struct {
	group         string
	body          []*segment
	discard       bool
	words, inputs []shellToken
	stdinText     bool
	piped         bool
}

// commandSegments splits the words of a command line at `;`, `&`, `|` and
// line breaks, without the `)` that closes a subshell on the last word. An `&`
// after a redirection (`>&`, `<&`) or before `>` (`&>`) belongs to the
// redirection, and a word of digits right before one is its descriptor, not an
// operand.
func commandSegments(tokens []shellToken) []*segment {
	return splitSegments(tokens, false)
}

func splitSegments(tokens []shellToken, groups bool) []*segment {
	var segments []*segment
	var parents [][]*segment
	var current *segment
	between := ""
	redirect := ""
	descriptor := ""
	for i := 0; i < len(tokens); i++ {
		tok := tokens[i]
		brace := groups && redirect == "" && tok.end == tok.pos+1
		if brace && current != nil && (tok.value == "{" || tok.value == "}") {
			_, _, hasProgram := simpleCommand(current.words)
			brace = tok.value == "{" && current.group == "" && !hasProgram
		}
		if len(parents) > 0 && ((tok.operator && tok.value == ")") || (brace && tok.value == "}")) {
			children := segments
			segments = parents[len(parents)-1]
			parents = parents[:len(parents)-1]
			current = segments[len(segments)-1] // Redirections after the close apply to the group.
			current.body = children
			between = ""
			continue
		}
		if (tok.operator && tok.value == "(") || (brace && tok.value == "{") {
			pipe := strings.ReplaceAll(between, "\n", "")
			parents = append(parents, append(segments, &segment{group: tok.value, piped: pipe == "|" || pipe == "|&"}))
			segments, current, between = nil, nil, ""
			continue
		}
		if tok.operator {
			switch {
			case redirect == "<" && tok.value == ">" && tokens[i-1].end == tok.pos:
			case (tok.value == "&" && redirect != "") || (tok.value == "|" && redirect == ">"):
			case tok.value == "&" && i+1 < len(tokens) && tokens[i+1].operator && tokens[i+1].value == ">":
				redirect = ">"
				i++
			case strings.Contains(";&|\n", tok.value):
				current = nil
				between += tok.value
				redirect = ""
			default:
				if redirect == "" {
					descriptor = ""
					if current != nil && len(current.words) > 0 && tokens[i-1].descriptor && digitsRE.MatchString(current.words[len(current.words)-1].value) {
						descriptor = current.words[len(current.words)-1].value
						current.words = current.words[:len(current.words)-1]
					}
				}
				redirect = tok.value
			}
			continue
		}
		if current == nil {
			pipe := strings.ReplaceAll(between, "\n", "")
			current = &segment{piped: pipe == "|" || pipe == "|&"}
			segments = append(segments, current)
			between = ""
		}
		// `N<` with another descriptor than 0 is not stdin.
		stdin := strings.TrimLeft(descriptor, "0") == ""
		switch {
		case redirect == "":
			current.words = append(current.words, tok)
		case stdin && redirect == "<":
			current.inputs = append(current.inputs, tok)
		case stdin && strings.HasPrefix(redirect, "<<"):
			current.stdinText = true
		case redirect == ">" && (descriptor == "" || strings.TrimLeft(descriptor, "0") == "1"):
			current.discard = tok.literal && tok.value == "/dev/null"
		}
		redirect = ""
		descriptor = ""
	}
	for i := len(parents) - 1; i >= 0; i-- {
		parent := parents[i]
		parent[len(parent)-1].body = segments
		segments = parent
	}
	if groups {
		return segments
	}
	for _, seg := range segments {
		if n := len(seg.words); n > 0 && !strings.Contains(seg.words[n-1].value, "(") && strings.HasSuffix(seg.words[n-1].value, ")") {
			seg.words[n-1].value = trailingParenRE.ReplaceAllString(seg.words[n-1].value, "")
		}
	}
	return segments
}

// stdinSource is where a message read from stdin comes from: files to read
// (none when the command line holds the text), or a program whose output
// cannot be read.
type stdinSource struct {
	files []fileToRead
	deny  string
}

// fileToRead is a message file and the directory it is read from.
type fileToRead struct {
	file *shellToken
	base string
}

// stdinOf returns where the stdin of a simple command comes from, or nil when
// nothing feeds it. Its own `<` wins over a heredoc and a pipe.
func stdinOf(inputs []shellToken, stdinText bool, feeder *pipedCommand, base string) *stdinSource {
	if len(inputs) > 0 {
		source := &stdinSource{}
		for i := range inputs {
			source.files = append(source.files, fileToRead{&inputs[i], base})
		}
		return source
	}
	if stdinText {
		return &stdinSource{}
	}
	if feeder == nil {
		return nil
	}
	return fedBy(feeder)
}

// fedBy returns what a piped command feeds: a file reader its operands, and
// without them its own stdin; echo and printf their own text; any other
// program cannot be read.
func fedBy(feeder *pipedCommand) *stdinSource {
	if feeder.source != nil {
		return feeder.source
	}
	if printers[feeder.program] {
		return &stdinSource{}
	}
	if fileReaders[feeder.program] == nil {
		return &stdinSource{deny: feeder.program}
	}
	operands := readerFiles(feeder)
	var files []fileToRead
	readsStdin := false
	for i := range operands {
		if operands[i].literal && stdinMessageFiles[operands[i].value] {
			readsStdin = true
		} else {
			files = append(files, fileToRead{&operands[i], feeder.cwd})
		}
	}
	if len(files) > 0 && !readsStdin {
		return &stdinSource{files: files}
	}
	// Without operands, or with a `-` among them, the reader reads its own
	// stdin; with nothing feeding it, the terminal.
	own := stdinOf(feeder.inputs, feeder.stdinText, feeder.feeder, feeder.cwd)
	if own == nil {
		return &stdinSource{deny: feeder.program}
	}
	if own.deny != "" {
		return own
	}
	return &stdinSource{files: append(files, own.files...)}
}

// readerFiles returns the operands of a file reader (`-` for stdin included),
// without options and their values.
func readerFiles(feeder *pipedCommand) []shellToken {
	valueOptions := fileReaders[feeder.program]
	var files []shellToken
	for i := 0; i < len(feeder.args); i++ {
		if valueOptions[strings.ToLower(feeder.args[i].value)] {
			i++
		} else if !strings.HasPrefix(feeder.args[i].value, "-") || feeder.args[i].value == "-" {
			files = append(files, feeder.args[i])
		}
	}
	return files
}

// programName strips a program word's path, a leading `\`, `(`, `{` or `$(`, and `.exe`.
func programName(value string) string {
	value = programPrefixRE.ReplaceAllString(value, "")
	return strings.TrimSuffix(strings.ToLower(value[strings.LastIndexAny(value, `/\`)+1:]), ".exe")
}

// simpleCommand returns the program of a simple command and the words after it.
// A wrapper's options and values end at the first git, gh, shell, file reader
// or printer word; without one the wrapper is the program, and xargs, which
// turns its stdin into arguments, only leads to git, gh or a shell.
func simpleCommand(words []shellToken) (string, []shellToken, bool) {
	i := 0
	for i < len(words) && (envAssignmentRE.MatchString(words[i].value) || reservedWords[words[i].value]) {
		i++
	}
	if i >= len(words) {
		return "", nil, false
	}
	if wrapper := programName(words[i].value); commandWrappers[wrapper] {
		leads := func(name string) bool {
			return name == "git" || name == "gh" || shellPrograms[name] || (wrapper != "xargs" && (fileReaders[name] != nil || printers[name]))
		}
		j := i + 1
		for j < len(words) && !leads(programName(words[j].value)) {
			j++
		}
		if j >= len(words) {
			return wrapper, words[i+1:], true
		}
		i = j
	}
	return programName(words[i].value), words[i+1:], true
}

// homePath expands a leading ~ or ~/ to the home directory.
func homePath(value string) (string, bool) {
	if value != "~" && !strings.HasPrefix(value, "~/") && !strings.HasPrefix(value, `~\`) {
		return value, true
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", false
	}
	if value == "~" {
		return home, true
	}
	return filepath.Join(home, value[2:]), true
}

// resolveDirectory returns the directory a `cd`, `pushd` or `git -C` operand
// names from base, or "" when it cannot be told (an expansion or an unknown base).
func resolveDirectory(base string, word *shellToken) string {
	if base == "" || word == nil || !word.literal || word.value == "" {
		return ""
	}
	value, ok := homePath(word.value)
	if !ok {
		return ""
	}
	if filepath.IsAbs(value) {
		return filepath.Clean(value)
	}
	return filepath.Join(base, value)
}

// changeDirectory returns the directory after a `cd`, `pushd` or `popd`.
func changeDirectory(base, program string, args []shellToken) string {
	if program == "popd" {
		return ""
	}
	var operands []shellToken
	for _, word := range args {
		if !cdOptionRE.MatchString(word.value) {
			operands = append(operands, word)
		}
	}
	if len(operands) == 0 {
		if program != "cd" {
			return ""
		}
		home, _ := homePath("~")
		return home
	}
	if len(operands) > 1 || operands[0].value == "-" {
		return ""
	}
	return resolveDirectory(base, &operands[0])
}

// shellScript returns the script word of `sh|bash|zsh|dash|ksh [options] -c <script>`.
func shellScript(args []shellToken) (string, bool) {
	for i := 0; i < len(args); i++ {
		value := args[i].value
		if value == "+o" || (shellOptionRE.MatchString(value) && strings.HasSuffix(value, "o") && !strings.Contains(value, "c")) {
			i++
			continue
		}
		if !shellOptionRE.MatchString(value) {
			return "", false
		}
		if strings.Contains(value, "c") {
			if i+1 < len(args) && args[i+1].value == "--" {
				i++
			}
			if i+1 < len(args) {
				return args[i+1].value, true
			}
			return "", false
		}
	}
	return "", false
}

// messageCommand returns the message options of a `git commit|merge` or
// `gh pr <sub>` simple command, with the directory git reads its files from.
func messageCommand(program string, args []shellToken, cwd string) (messageTarget, bool) {
	i := 0
	base := cwd
	command := ""
	if program == "git" {
		for i < len(args) && strings.HasPrefix(args[i].value, "-") {
			switch {
			case args[i].value == "-C":
				var operand *shellToken
				if i+1 < len(args) {
					operand = &args[i+1]
				}
				base = resolveDirectory(base, operand)
				i += 2
			case gitValueOptions[args[i].value]:
				i += 2
			default:
				i++
			}
		}
		if i < len(args) {
			command = "git " + args[i].value
		}
	} else if program == "gh" && len(args) > 0 && args[0].value == "pr" {
		i = 1
		for i < len(args) && strings.HasPrefix(args[i].value, "-") {
			if ghPRValueOptions[args[i].value] {
				i += 2
			} else {
				i++
			}
		}
		if i < len(args) {
			command = "gh pr " + args[i].value
		}
	}
	options, ok := messageCommands[command]
	if !ok {
		return messageTarget{}, false
	}
	return messageTarget{messageOptions: options, args: args[i+1:], cwd: base}, true
}

// longOption returns the long option of names a word names, as written
// (`--name`, `--name=…`, or with abbreviate a prefix of at least `--xy`).
func longOption(value string, names []string, abbreviate bool) string {
	if !strings.HasPrefix(value, "--") {
		return ""
	}
	name, _, _ := strings.Cut(value, "=")
	for _, option := range names {
		if strings.HasPrefix(option, "--") && (option == name || (abbreviate && len(name) >= 4 && strings.HasPrefix(option, name))) {
			return name
		}
	}
	return ""
}

// messageFiles returns the words a message option names as its file; a
// missing value is nil.
func messageFiles(target messageTarget) []*shellToken {
	var files []*shellToken
	args := target.args
	for i := 0; i < len(args); i++ {
		value := args[i].value
		if value == "--" {
			break
		}
		textOption := longOption(value, target.text, target.abbreviate)
		if slices.Contains(target.text, value) {
			textOption = value
		}
		if textOption != "" {
			if value == textOption {
				i++
			}
			continue
		}
		option := longOption(value, target.long, target.abbreviate)
		if option == "" {
			for _, name := range target.short {
				if strings.HasPrefix(value, name) {
					option = name
					break
				}
			}
		}
		if option == "" {
			continue
		}
		if value == option {
			if i+1 < len(args) {
				file := args[i+1]
				files = append(files, &file)
			} else {
				files = append(files, nil)
			}
			i++
			continue
		}
		skip := len(option)
		if strings.HasPrefix(option, "--") {
			skip++
		}
		files = append(files, &shellToken{value: value[skip:], literal: args[i].literal})
	}
	return files
}

// readMessageFile reads a regular file under 1 MiB, its path resolved against
// base (the directory git reads it from; "" when unknown) and ~/ against the
// home directory.
func readMessageFile(file *shellToken, base string) (string, bool) {
	if file == nil || !file.literal || file.value == "" {
		return "", false
	}
	name := file.value
	if strings.HasPrefix(name, "~/") || strings.HasPrefix(name, `~\`) {
		expanded, ok := homePath(name)
		if !ok {
			return "", false
		}
		name = expanded
	}
	if !filepath.IsAbs(name) {
		if base == "" {
			return "", false
		}
		name = filepath.Join(base, name)
	}
	info, err := os.Stat(name)
	if err != nil || !info.Mode().IsRegular() || info.Size() >= maxScanSizeBytes {
		return "", false
	}
	data, err := os.ReadFile(name)
	if err != nil {
		return "", false
	}
	return string(data), true
}

// decodeEscapes decodes the printf, echo -e and $'…' escapes of a text.
func decodeEscapes(text string) string {
	return escapeRE.ReplaceAllStringFunc(text, func(all string) string {
		m := escapeRE.FindStringSubmatch(all)
		var code int64
		var err error
		switch {
		case m[5] == "n":
			return "\n"
		case m[5] == "t":
			return "\t"
		case m[5] == "r":
			return "\r"
		case m[1] != "":
			code, err = strconv.ParseInt(m[1], 16, 32)
		case m[2] != "":
			code, err = strconv.ParseInt(m[2], 16, 32)
		case m[3] != "":
			code, err = strconv.ParseInt(m[3], 16, 64)
		default:
			code, err = strconv.ParseInt(m[4], 8, 32)
		}
		// A surrogate or a code point past Unicode stays as written, as in the Node hook.
		if err != nil || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) {
			return all
		}
		return string(rune(code))
	})
}

// hasAttribution checks a text as written and as the shell or git reads it:
// escapes decoded, the backslashes an unquoted word drops dropped, and a
// `--trailer token=value` read as `token: value`.
func hasAttribution(text string) bool {
	for _, spelling := range []string{text, decodeEscapes(text), backslashRE.ReplaceAllString(text, "$1")} {
		if forbiddenAttributionRE.MatchString(trailerEqualsRE.ReplaceAllString(spelling, "$1:")) {
			return true
		}
	}
	return false
}

// checkCommitAttribution ports checkCommitAttribution from
// scripts/hooks/pre-tool-use.js: it checks the message of a `git commit|merge`
// and the title, body or comment of a `gh pr create|new|edit|comment|review|merge`
// wherever it travels (attribution-guard-gaps): the whole command text, its quoted strings and
// words, the scripts of `sh -c`, the files the message options name, read
// from the directory git uses (`cd`, `git -C`), and, for a message read from
// stdin, the file of its `<` or of a file reader piped into it (other programs
// but echo and printf deny). A file it cannot read is denied
// (ADR 0008). An empty workspace is the working directory. Returns "" when
// clean or not such a command.
func checkCommitAttribution(command, workspace string) string {
	if workspace == "" {
		if wd, err := os.Getwd(); err == nil {
			workspace = wd
		}
	}
	return attributionIn(command, workspace, 0, nil)
}

func sourceFeeder(source *stdinSource) *pipedCommand {
	if source == nil {
		return nil
	}
	return &pipedCommand{source: source}
}

func attributionIn(command, workspace string, depth int, inherited *pipedCommand) string {
	if !attributionPrefilterRE.MatchString(command) {
		return ""
	}
	tokens := tokenizeShell(command, false, true)
	type script struct {
		text, cwd string
		input     *pipedCommand
	}
	var targets []messageTarget
	var scripts []script
	cwd := workspace
	inspect := func(seg *segment, feeder *pipedCommand) *pipedCommand {
		program, args, ok := simpleCommand(seg.words)
		// A piped segment always feeds something: one with no program feeds what cannot be read.
		if !ok || program == "" {
			first := "?"
			if len(seg.words) > 0 {
				first = seg.words[0].value
			}
			return &pipedCommand{program: first}
		}
		node := &pipedCommand{nil, program, args, cwd, seg.inputs, seg.stdinText, feeder}
		switch {
		case directoryCommands[program]:
			cwd = changeDirectory(cwd, program, args)
		case shellPrograms[program]:
			if text, found := shellScript(args); found {
				input := stdinOf(seg.inputs, seg.stdinText, feeder, cwd)
				scripts = append(scripts, script{text, cwd, sourceFeeder(input)})
			}
		default:
			if target, found := messageCommand(program, args, cwd); found {
				target.shellCwd, target.inputs, target.stdinText, target.feeder = cwd, seg.inputs, seg.stdinText, feeder
				targets = append(targets, target)
			}
		}
		return node
	}
	// Only the last command of each pipeline contributes to a group's output.
	var scan func([]*segment, *pipedCommand, int) *stdinSource
	scan = func(segments []*segment, input *pipedCommand, level int) *stdinSource {
		var previous *pipedCommand
		output := &stdinSource{}
		for i, seg := range segments {
			feeder := input
			if seg.piped {
				feeder = previous
			}
			pipesOut := i+1 < len(segments) && segments[i+1].piped
			if seg.group != "" {
				if level >= 32 {
					return nil
				}
				base := cwd
				source := stdinOf(seg.inputs, seg.stdinText, feeder, cwd)
				group := scan(seg.body, sourceFeeder(source), level+1)
				if group == nil {
					return nil
				}
				if seg.group == "(" || seg.piped || pipesOut {
					cwd = base
				}
				previous = &pipedCommand{program: "}"}
				if seg.group == "(" {
					previous = sourceFeeder(group)
				}
			} else {
				previous = inspect(seg, feeder)
			}
			if level > 0 && !pipesOut && !seg.discard && output.deny == "" {
				part := fedBy(previous)
				// Bound repeated reads of inherited input.
				switch {
				case part.deny != "":
					output.deny = part.deny
				case len(output.files)+len(part.files) > len(tokens):
					output.deny = "(…)"
				default:
					output.files = append(output.files, part.files...)
				}
			}
		}
		return output
	}
	if scan(splitSegments(tokens, true), inherited, 0) == nil {
		return unreadableStdinReason("(…)")
	}
	if len(targets) == 0 && len(scripts) == 0 && !messageCommandMentionRE.MatchString(command) {
		return ""
	}
	texts := []string{command}
	for _, match := range quotedStringRE.FindAllStringSubmatch(command, -1) {
		if strings.HasPrefix(match[0], `"`) {
			texts = append(texts, match[1])
		} else {
			texts = append(texts, match[2])
		}
	}
	for _, tok := range tokens {
		if tok.operator {
			continue
		}
		texts = append(texts, tok.value)
		if equals := strings.Index(tok.value, "="); strings.HasPrefix(tok.value, "-") && equals > 0 {
			texts = append(texts, tok.value[equals+1:])
		}
	}
	for _, text := range texts {
		if hasAttribution(text) {
			return attributionReason
		}
	}
	if depth < maxShellDepth {
		for _, nested := range scripts {
			if reason := attributionIn(nested.text, nested.cwd, depth+1, nested.input); reason != "" {
				return reason
			}
		}
	}
	for _, target := range targets {
		// Message files are read where git runs (git -C); what feeds stdin,
		// where the shell runs.
		var toRead []fileToRead
		fromStdin := false
		for _, file := range messageFiles(target) {
			if file != nil && file.literal && stdinMessageFiles[file.value] {
				fromStdin = true
			} else {
				toRead = append(toRead, fileToRead{file, target.cwd})
			}
		}
		if fromStdin {
			if source := stdinOf(target.inputs, target.stdinText, target.feeder, target.shellCwd); source != nil {
				if source.deny != "" {
					return unreadableStdinReason(source.deny)
				}
				toRead = append(toRead, source.files...)
			}
		}
		for _, entry := range toRead {
			file := entry.file
			content, ok := readMessageFile(file, entry.base)
			if !ok {
				name := ""
				if file != nil {
					name = file.value
				}
				return unreadableMessageReason(name)
			}
			if forbiddenAttributionRE.MatchString(content) {
				return attributionReason
			}
		}
	}
	return ""
}

// isRiskyAction mirrors isRiskyAction from scripts/hooks/lib/git-state.js.
// Returns true only when a command matches "git commit". File-write tools
// (Edit, Write, etc.) are no longer considered risky on their own: the guard
// behaves like a pre-commit check rather than firing on every edit.
func isRiskyAction(cmds []string) bool {
	for _, cmd := range cmds {
		if gitCommitPatternRE.MatchString(cmd) {
			return true
		}
	}
	return false
}

func init() {
	Register(&preToolUseHandler{})
}

type preToolUseHandler struct{}

func (h *preToolUseHandler) Name() string { return "pre-tool-use" }

type toolInput struct {
	Command  *string
	Commands []json.RawMessage
}

// Match exact keys as Node does. Decoding into a struct would let Command
// overwrite command, potentially hiding a denial even in automatic runs.
func (in *toolInput) UnmarshalJSON(data []byte) error {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return err
	}
	*in = toolInput{}
	var command string
	if raw := fields["command"]; len(raw) > 0 && raw[0] == '"' && json.Unmarshal(raw, &command) == nil {
		in.Command = &command
	}
	if raw := fields["commands"]; raw != nil {
		return json.Unmarshal(raw, &in.Commands)
	}
	return nil
}

type preToolUseInput struct {
	AgentType      string    `json:"agent_type"`
	ToolName       string    `json:"tool_name"`
	PermissionMode string    `json:"permission_mode"`
	ToolInput      toolInput `json:"tool_input"`
}

// extractCommands ports extractCommands from pre-tool-use.js:
// collects strings from tool_input.command (string) and tool_input.commands
// (array of strings or {command:string} objects).
func extractCommands(input *preToolUseInput) []string {
	if input == nil {
		return nil
	}
	var cmds []string
	if input.ToolInput.Command != nil {
		cmds = append(cmds, *input.ToolInput.Command)
	}
	for _, raw := range input.ToolInput.Commands {
		// Try string first.
		var s string
		if err := json.Unmarshal(raw, &s); err == nil {
			cmds = append(cmds, s)
			continue
		}
		// Try {command: string} object.
		var obj map[string]json.RawMessage
		if json.Unmarshal(raw, &obj) == nil && json.Unmarshal(obj["command"], &s) == nil && s != "" {
			cmds = append(cmds, s)
		}
	}
	return cmds
}

// The same worker boundary as scripts/hooks/pre-tool-use.js. The launcher
// gives OSPEC_TARGET priority over a reused Claude plugin layout.
const workerReason = "Bloqueado para idd-worker. Devuelve el control al hilo principal para gestionar la unidad, las decisiones o la entrega."

func claudeWorker(agent string) bool {
	if agent != "idd-worker" && agent != "ospec-workflow:idd-worker" {
		return false
	}
	target := os.Getenv("OSPEC_TARGET")
	return target == "claude" || (target == "" && os.Getenv("CLAUDE_PLUGIN_ROOT") != "")
}

func ospecProgram(name string) bool {
	return name == "ospec" || name == "ospec.cmd" || name == "ospec.js" || name == "$ospec"
}

var workerWrapperValues = map[string]*regexp.Regexp{
	"xargs":  regexp.MustCompile("^-(?:[0oprtx]*[aEdILnPs]|-(?:arg-file|delimiter|max-lines|max-args|max-procs|max-chars|process-slot-var))$"),
	"stdbuf": regexp.MustCompile("^-(?:[ioe]|-(?:input|output|error))$"),
	"ionice": regexp.MustCompile("^-(?:[cnPpu]|-(?:class|classdata|pgid|pid|uid))$"),
}

func reservedCommand(name string, args []string, depth int) bool {
	nested := func(text string) bool { return depth >= maxShellDepth || reservedShell(text, depth+1) }
	// Re-enter the command walker without interpreting data as shell syntax.
	executes := func(argv []string) bool {
		quoted := make([]string, len(argv))
		for i, word := range argv {
			quoted[i] = "'" + strings.ReplaceAll(word, "'", "'\\''") + "'"
		}
		return len(argv) > 0 && nested(strings.Join(quoted, " "))
	}
	switch {
	case name == "eval":
		return nested(strings.Join(args, " "))
	case shellPrograms[name]:
		for i, arg := range args {
			if shellOptionRE.MatchString(arg) && strings.Contains(arg, "c") {
				return slices.ContainsFunc(args[i+1:], nested)
			}
		}
		return false
	case name == "cmd" || pwshShells[name]:
		for i, arg := range args {
			if name == "cmd" {
				switch strings.ToLower(arg) {
				case "/c", "//c", "/k", "//k":
					return nested(strings.Join(args[i+1:], " "))
				}
			} else if pwshCodeOptRe.MatchString(arg) {
				return nested(strings.Join(args[i+1:], " "))
			}
		}
		return false
	case name == "find":
		for i := 0; i < len(args); i++ {
			switch args[i] {
			case "-name", "-iname", "-path", "-ipath", "-wholename", "-iwholename", "-regex", "-iregex", "-lname", "-ilname", "-printf", "-fprint", "-fprint0":
				i++
			case "-fprintf":
				i += 2
			case "-exec", "-execdir", "-ok", "-okdir":
				start := i + 1
				for i = start; i < len(args) && args[i] != ";" && !(args[i] == "+" && args[i-1] == "{}"); i++ {
				}
				if executes(args[start:i]) {
					return true
				}
			}
		}
		return false
	case workerWrapperValues[name] != nil:
		i := 0
		for i < len(args) && strings.HasPrefix(args[i], "-") {
			opt := args[i]
			i++
			if opt == "--" {
				break
			}
			if workerWrapperValues[name].MatchString(opt) && i < len(args) {
				i++
			}
		}
		return executes(args[i:])
	case name == "git" || name == "gh":
		i := 0
		for i < len(args) && strings.HasPrefix(args[i], "-") {
			if (name == "git" && (args[i] == "-C" || gitValueOptions[args[i]])) || (name == "gh" && ghPRValueOptions[args[i]]) {
				i++
			}
			i++
		}
		if i >= len(args) {
			return false
		}
		if name == "gh" {
			return args[i] == "pr"
		}
		return args[i] == "commit" || args[i] == "push"
	case name == "node" || name == "nodejs":
		script := slices.IndexFunc(args, func(arg string) bool { return programName(arg) == "ospec.js" })
		if script < 0 {
			return false
		}
		args = args[script+1:]
	case !ospecProgram(name):
		return false
	}

	// Skip option values, even before or between ospec positionals.
	var words []string
	var run string
	for i := 0; i < len(args); i++ {
		arg := args[i]
		if arg == "--command" && i+1 < len(args) {
			run = args[i+1]
		}
		if strings.HasPrefix(arg, "--command=") {
			run = strings.TrimPrefix(arg, "--command=")
		}
		switch arg {
		case "--", "--json", "--close", "--resolve", "--open", "--stdin", "--cancel":
		default:
			if !strings.HasPrefix(arg, "-") {
				words = append(words, arg)
			} else if !strings.Contains(arg, "=") {
				i++
			}
		}
	}
	if len(words) == 0 {
		return false
	}
	switch words[0] {
	case "abandon", "close", "review":
		return true
	case "check":
		return slices.Contains(args, "--close")
	case "record":
		return len(words) > 1 && (words[1] == "worker-start" || words[1] == "worker-return" || (words[1] == "gate" && slices.Contains(args, "--resolve")))
	case "run":
		return run != "" && nested(run)
	}
	return false
}

var workerQuoted = regexp.MustCompile(quotedStringRE.String() + "|\\\\[\\s\\S]")
var workerEscape = regexp.MustCompile("^\\\\[\\w./-]$")

func reservedShell(command string, depth int) bool {
	// Keep Windows paths and check the POSIX reading of unquoted escapes too.
	posix := workerQuoted.ReplaceAllStringFunc(command, func(word string) string {
		if workerEscape.MatchString(word) {
			return word[1:]
		}
		return word
	})
	return reservedLine(command, depth) || (posix != command && reservedLine(posix, depth))
}

func reservedLine(command string, depth int) bool {
	var program string
	var args []string
	denied := false
	walkShellCommands(command, shellVisitor{
		input:   func(shellToken) {},
		command: func(name string, _ shellToken) { program = name },
		word:    func(_ string, token shellToken) { args = append(args, stripUnmatchedClosing(token)) },
		end: func(string) {
			if program != "" && !denied {
				denied = reservedCommand(program, args, depth)
			}
			program, args = "", nil
		},
	})
	return denied || slices.ContainsFunc(shellSubstitutions(command), func(body string) bool { return depth >= maxShellDepth || reservedShell(body, depth+1) })
}

const markerOverwriteReason = "Bloqueado: el contenido lleva el marcador [REDACTED:…] de ospec y el fichero destino guarda secretos reales; escribirlo los destruiría. Edita solo las líneas sin secretos, o pide al usuario que cambie el valor."

func readSmallFile(filePath string) (string, bool) {
	// Only a regular file: reading a FIFO would never return.
	info, err := os.Stat(filePath)
	if err != nil || !info.Mode().IsRegular() || info.Size() >= maxScanSizeBytes {
		return "", false
	}
	content, err := os.ReadFile(filePath)
	if err != nil {
		return "", false
	}
	return string(content), true
}

// fileHoldsSecrets reports whether the file on disk holds something the
// output redaction would hide.
func fileHoldsSecrets(filePath string) bool {
	content, ok := readSmallFile(filePath)
	if !ok {
		return false
	}
	_, kinds := redactSecrets(content, redactOptionsFor([]string{filePath}, nil))
	return len(kinds) > 0
}

// readCoveredByRedaction: the read exemption holds only when the redacted
// content leaves nothing the guard asks about (an unreadable or oversized file
// asks): no private key, no known token and no generic credential, except a
// placeholder or letters-only password outside a file sensitive by name
// (isCoveredByRedaction). The mode of the file counts only when PostToolUse
// will use it too (named: a path key of the call names the file); a file named
// any other way, as the glob of a search, is redacted in normal mode. Its name
// counts either way.
func readCoveredByRedaction(filePath string, named bool) bool {
	content, ok := readSmallFile(filePath)
	if !ok {
		return false
	}
	fileOptions := redactOptionsFor([]string{filePath}, nil)
	options := redactOptions{}
	if named {
		options = fileOptions
	}
	return isCoveredByRedaction(content, options, fileOptions.sensitiveFile)
}

var shellOperandSeparatorRe = regexp.MustCompile("[ \t\r\n\f\v;|&<>\"'`]+")

// readTools: tools whose result is only what they read; anything else
// (writes, MCP uploads) may move a file without its content passing through
// PostToolUse. Names are compared without punctuation and in lower case.
var readTools = map[string]bool{"read": true, "grep": true, "glob": true, "ls": true, "list": true, "viewfile": true, "notebookread": true}

var toolNamePunctuationRe = regexp.MustCompile(`[^a-z0-9]`)

func isReadTool(toolName string) bool {
	return readTools[toolNamePunctuationRe.ReplaceAllString(strings.ToLower(toolName), "")]
}

// noDecision is the output of a call without objection: empty stdout, so the
// host applies its own permission prompt and rules. An affirmative allow would
// skip them (OSP-017).
var noDecision []byte

// makeDecision builds the hookSpecificOutput JSON blob.
func makeDecision(decision, reason string) []byte {
	type hookOutput struct {
		HookEventName            string `json:"hookEventName"`
		PermissionDecision       string `json:"permissionDecision"`
		PermissionDecisionReason string `json:"permissionDecisionReason"`
	}
	type output struct {
		HookSpecificOutput hookOutput `json:"hookSpecificOutput"`
	}
	out := output{
		HookSpecificOutput: hookOutput{
			HookEventName:            "PreToolUse",
			PermissionDecision:       decision,
			PermissionDecisionReason: reason,
		},
	}
	var b strings.Builder
	encoder := json.NewEncoder(&b)
	// JSON.stringify never escapes <, > or &: keep the bytes identical.
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(out)
	return []byte(strings.TrimSuffix(b.String(), "\n"))
}

func findWorkspaceRoot() string {
	cwd, err := os.Getwd()
	if err != nil {
		return "."
	}
	dir := cwd
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		if _, err := os.Stat(filepath.Join(dir, "package.json")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return cwd
}

// resolveExistingFile returns the absolute path of a file-system path if it
// resolves to an existing regular file, trying first as-is and then relative
// to the workspace root. Returns ("", false) when neither location exists.
func resolveExistingFile(cleaned string) (string, bool) {
	if info, err := os.Stat(cleaned); err == nil && !info.IsDir() {
		if abs, err := filepath.Abs(cleaned); err == nil {
			return abs, true
		}
	}
	root := findWorkspaceRoot()
	rel := filepath.Join(root, cleaned)
	if info, err := os.Stat(rel); err == nil && !info.IsDir() {
		if abs, err := filepath.Abs(rel); err == nil {
			return abs, true
		}
	}
	return "", false
}

func extractPaths(v interface{}) []string {
	var paths []string
	var traverse func(x interface{})
	traverse = func(x interface{}) {
		if x == nil {
			return
		}
		switch val := x.(type) {
		case string:
			cleaned := val
			if strings.HasPrefix(cleaned, "file://") {
				cleaned = strings.TrimPrefix(cleaned, "file://")
				cleaned = strings.TrimPrefix(cleaned, "/")
			}
			if abs, ok := resolveExistingFile(cleaned); ok {
				paths = append(paths, abs)
			}
		case []interface{}:
			for _, item := range val {
				traverse(item)
			}
		case map[string]interface{}:
			for _, item := range val {
				traverse(item)
			}
		}
	}
	traverse(v)
	return paths
}

// Claude and VS Code use snake_case argument names; OpenCode uses camelCase.
var declaredPathKeys = map[string]bool{
	"file_path": true, "filePath": true, "path": true, "target_file": true, "notebook_path": true,
}

var contentKeys = map[string]bool{
	"content": true, "contents": true, "new_string": true, "newString": true, "new_str": true, "old_string": true, "oldString": true, "text": true,
}

// cliOwnedReason, writeToolRe and patchFileRe port writesCliOwnedFile of
// pre-tool-use.js: the ospec CLI owns the state of an IDD change, its archive,
// the review receipts and the turn count (E1.43, E1.160, ADR 0002), so a tool
// that writes a file or a shell command that writes, moves or deletes them (or
// deletes/moves their ancestor directories) never touches them, whatever the
// permission mode. A tool writes when its name says so; a patch tool names its
// files in the patch headers.
const cliOwnedReason = "Bloqueado: este fichero es del CLI de ospec (el estado de un cambio IDD, su archivo, un recibo de review o la cuenta de turnos). Avanza con los comandos de ospec (record, run, check, review, close); no lo edites a mano."

// copy, append, save and upload cover third-party MCP tools (E1.46).
var writeToolRe = regexp.MustCompile(`write|edit|patch|create|replace|insert|delete|remove|move|rename|copy|append|save|upload`)

// ownedPathKeys: a move or a copy names both ends (MCP filesystem move_file);
// both count.
var ownedPathKeys = map[string]bool{
	"file_path": true, "filePath": true, "path": true, "target_file": true, "notebook_path": true, "source": true, "destination": true,
}

// stateFileRe: the state, and the .tmp and .bak the atomic write leaves, which
// reading the change restores as the state.
var stateFileRe = regexp.MustCompile(`^state\.yaml(?:\.|$)`)
var patchFileRe = regexp.MustCompile(`(?m)^[ \t]*\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$`)
var pathSeparatorsRe = regexp.MustCompile(`[\\/]+`)

func collectStrings(value interface{}) []string {
	var found []string
	var walk func(interface{})
	walk = func(current interface{}) {
		switch typed := current.(type) {
		case string:
			found = append(found, typed)
		case map[string]interface{}:
			for _, child := range typed {
				walk(child)
			}
		case []interface{}:
			for _, child := range typed {
				walk(child)
			}
		}
	}
	walk(value)
	return found
}

// isCLIOwnedPath: idd/<change>/state.yaml (with its .tmp and .bak),
// idd/archive/ or .ospec/review-receipts/ and anything under them, and the
// turn count .ospec/turns (E1.49), wherever the path holds them and in any
// case.
func isCLIOwnedPath(filePath string) bool {
	var segments []string
	for _, segment := range pathSeparatorsRe.Split(strings.ToLower(filePath), -1) {
		if segment != "" {
			segments = append(segments, segment)
		}
	}
	at := func(index int) string {
		if index < len(segments) {
			return segments[index]
		}
		return ""
	}
	for index, segment := range segments {
		after := len(segments) - index - 1
		if segment == "idd" && ((at(index+1) == "archive" && after >= 1) || (after == 2 && stateFileRe.MatchString(at(index+2)))) {
			return true
		}
		if segment == ".ospec" && ((at(index+1) == "review-receipts" && after >= 1) || (at(index+1) == "turns" && after == 1)) {
			return true
		}
	}
	return false
}

func writesCLIOwnedFile(toolName string, stdin []byte, cmds []string) bool {
	name := toolNamePunctuationRe.ReplaceAllString(strings.ToLower(toolName), "")
	var raw struct {
		ToolInput interface{} `json:"tool_input"`
	}
	_ = json.Unmarshal(stdin, &raw)
	if !readTools[name] && writeToolRe.MatchString(name) {
		files := collectKeyedStrings(raw.ToolInput, ownedPathKeys)
		if strings.Contains(name, "patch") {
			for _, text := range collectStrings(raw.ToolInput) {
				for _, match := range patchFileRe.FindAllStringSubmatch(text, -1) {
					files = append(files, strings.TrimSpace(match[1]))
				}
			}
		}
		for _, file := range files {
			if absolute, err := filepath.Abs(file); err == nil && isCLIOwnedPath(absolute) {
				return true
			}
		}
	}
	if len(cmds) == 0 || strings.Contains(name, "patch") || readTools[name] {
		return false
	}
	workspace, _ := os.Getwd()
	if rawMap, ok := raw.ToolInput.(map[string]interface{}); ok {
		if dir, ok := rawMap["cwd"].(string); ok && dir != "" {
			workspace = resolveShellPath(workspace, dir)
		} else if dir, ok := rawMap["Cwd"].(string); ok && dir != "" {
			workspace = resolveShellPath(workspace, dir)
		}
	}
	for _, cmd := range cmds {
		if shellWritesCLIOwned(cmd, workspace) {
			return true
		}
	}
	return false
}

func collectKeyedStrings(value interface{}, keys map[string]bool) []string {
	var found []string
	var walk func(interface{})
	walk = func(current interface{}) {
		switch typed := current.(type) {
		case map[string]interface{}:
			for key, child := range typed {
				if text, ok := child.(string); ok && keys[key] {
					found = append(found, text)
					continue
				}
				walk(child)
			}
		case []interface{}:
			for _, child := range typed {
				walk(child)
			}
		}
	}
	walk(value)
	return found
}

// applyPermissionMode degrades advisory `ask` decisions to `allow` plus a
// top-level systemMessage when the session runs in bypassPermissions: a hook
// `ask` overrides the user's chosen permission mode, so keeping it would
// re-introduce the prompts the user explicitly opted out of. `deny` decisions
// are the hard safety floor and are never degraded. Ports applyPermissionMode
// from scripts/hooks/pre-tool-use.js.
// REQ-hooks-005: on the codex target, ASK is unsupported by the host. The
// wrapper signals this via TWO env vars that must both be present:
// OSPEC_TARGET=codex (target selector) AND OSPEC_CODEX_WRAPPER=1 (a
// per-invocation marker the codex-generated hooks.json command inlines
// directly on the command line — see codexHooks in
// scripts/lib/target-transform.js). Requiring both closes the gap where a
// leftover shell export, CI env var, or repo .env auto-loaded OSPEC_TARGET
// alone into an unrelated session would silently degrade every ASK-class
// decision there too; OSPEC_CODEX_WRAPPER is set fresh by the wrapper's own
// command string for that single invocation, not inherited ambient state.
// DENY stays undegraded, same as the existing bypass path.
func applyPermissionMode(out []byte, permissionMode string) []byte {
	codexWrapper := os.Getenv("OSPEC_TARGET") == "codex" && os.Getenv("OSPEC_CODEX_WRAPPER") == "1"
	if permissionMode != "bypassPermissions" && !codexWrapper {
		return out
	}
	return degradeAsk(out)
}

// decodeDecision reads the decision and reason of a hook output; ok is false
// when it holds none.
func decodeDecision(out []byte) (event, decision, reason string, ok bool) {
	var decoded struct {
		HookSpecificOutput struct {
			HookEventName            string `json:"hookEventName"`
			PermissionDecision       string `json:"permissionDecision"`
			PermissionDecisionReason string `json:"permissionDecisionReason"`
		} `json:"hookSpecificOutput"`
	}
	if len(out) == 0 || json.Unmarshal(out, &decoded) != nil {
		return "", "", "", false
	}
	output := decoded.HookSpecificOutput
	return output.HookEventName, output.PermissionDecision, output.PermissionDecisionReason, true
}

// degradeAsk turns an ask into allow, with its reason as a top-level advisory,
// and leaves anything else unchanged.
func degradeAsk(out []byte) []byte {
	event, decision, reason, ok := decodeDecision(out)
	if !ok || decision != "ask" {
		return out
	}
	type hookOutput struct {
		HookEventName            string `json:"hookEventName"`
		PermissionDecision       string `json:"permissionDecision"`
		PermissionDecisionReason string `json:"permissionDecisionReason"`
	}
	type output struct {
		SystemMessage      string     `json:"systemMessage"`
		HookSpecificOutput hookOutput `json:"hookSpecificOutput"`
	}
	degraded := output{
		SystemMessage: "[ospec advisory] " + reason,
		HookSpecificOutput: hookOutput{
			HookEventName:            event,
			PermissionDecision:       "allow",
			PermissionDecisionReason: reason,
		},
	}
	b, err := json.Marshal(degraded)
	if err != nil {
		return out
	}
	return b
}

// The permission policy of an automatic run (E1.111, REQ-hooks-035); ports
// applyAutoRun from scripts/hooks/pre-tool-use.js and shares its names with
// scripts/lib/auto-permission.js.
const (
	autoSessionEnv     = "OSPEC_AUTO_SESSION"
	autoAllowEnv       = "OSPEC_AUTO_ALLOW"
	autoRequestsFile   = "permission-requests.jsonl"
	autoApprovedReason = "ospec auto: the user approved this exact call for this turn."
)

func autoDenyReason(reason string) string {
	return "ospec auto: " + reason + " This run has no user to ask: when your turn ends it stops and asks the user to approve this exact call. End your turn now, or continue without it."
}

// callCommands: the shell commands of a tool input, `command` and each string
// or `{command}` of `commands`; ports callCommands of
// scripts/lib/auto-permission.js.
func callCommands(toolInput map[string]interface{}) []string {
	var commands []string
	if command, ok := toolInput["command"].(string); ok {
		commands = append(commands, command)
	}
	entries, _ := toolInput["commands"].([]interface{})
	for _, entry := range entries {
		switch value := entry.(type) {
		case string:
			commands = append(commands, value)
		case map[string]interface{}:
			if command, ok := value["command"].(string); ok {
				commands = append(commands, command)
			}
		}
	}
	return commands
}

// shellNotes: the free text a host adds to a shell call, which a retry may
// reword.
var shellNotes = map[string]bool{"description": true, "explanation": true}

// framed puts the length of text in UTF-8 bytes in front of it, so no content
// reads as a separator.
func framed(text string) string {
	return strconv.Itoa(len(text)) + ":" + text
}

// valueEntries: every value of a tool input, objects and arrays included,
// framed with the keys (k) and indexes (i) that lead to it and tagged by its
// type: s string, n number (as JSON writes it), b boolean, z null, a array
// (with its length), o object. Ports valueEntries of
// scripts/lib/auto-permission.js.
func valueEntries(value interface{}, at []string, found []string) []string {
	add := func(tagged string) {
		var entry strings.Builder
		entry.WriteString(strconv.Itoa(len(at)) + ":")
		for _, step := range at {
			entry.WriteString(framed(step))
		}
		entry.WriteString(framed(tagged))
		found = append(found, entry.String())
	}
	switch typed := value.(type) {
	case string:
		add("s" + typed)
	case float64:
		if typed == 0 {
			typed = 0 // JSON writes -0 as 0.
		}
		number, _ := json.Marshal(typed)
		add("n" + string(number))
	case bool:
		add("b" + strconv.FormatBool(typed))
	case nil:
		add("z")
	case []interface{}:
		add("a" + strconv.Itoa(len(typed)))
		for index, child := range typed {
			found = valueEntries(child, append(slices.Clone(at), "i"+strconv.Itoa(index)), found)
		}
	case map[string]interface{}:
		add("o")
		for key, child := range typed {
			found = valueEntries(child, append(slices.Clone(at), "k"+key), found)
		}
	}
	return found
}

// callKey is the key an approval names, as hexadecimal SHA-256 of its tool
// and every value of its input, sorted by their UTF-8 bytes; a shell call
// leaves out the free text its host adds. Ports callKey of
// scripts/lib/auto-permission.js.
func callKey(toolName string, toolInput map[string]interface{}) string {
	bound := toolInput
	if len(callCommands(toolInput)) > 0 {
		bound = map[string]interface{}{}
		for key, value := range toolInput {
			if !shellNotes[key] {
				bound[key] = value
			}
		}
	}
	entries := valueEntries(bound, nil, nil)
	slices.Sort(entries)
	sum := sha256.Sum256([]byte(framed(toolName) + strings.Join(entries, "")))
	return hex.EncodeToString(sum[:])
}

type autoRequest struct {
	Tool   string          `json:"tool"`
	Input  json.RawMessage `json:"input"`
	Reason string          `json:"reason"`
}

// recordAutoRequest appends the request to the run's directory, never through
// a link or into a FIFO the session may have left there.
func recordAutoRequest(dir string, request autoRequest) {
	if !filepath.IsAbs(dir) {
		return
	}
	if info, err := os.Lstat(dir); err != nil || !info.IsDir() {
		return
	}
	file := filepath.Join(dir, autoRequestsFile)
	// A missing file is created exclusively, which fails on a link that
	// appears meanwhile, dangling or not; an existing one is never opened
	// through a link where the system can refuse it.
	flags := os.O_APPEND | os.O_WRONLY | syscall.O_NONBLOCK | openNoFollow
	if info, err := os.Lstat(file); err != nil {
		flags |= os.O_CREATE | os.O_EXCL
	} else if !info.Mode().IsRegular() {
		return
	}
	var line strings.Builder
	encoder := json.NewEncoder(&line)
	encoder.SetEscapeHTML(false)
	if encoder.Encode(request) != nil {
		return
	}
	beforeAutoRequestOpen(file)
	handle, err := os.OpenFile(file, flags, 0o644)
	if err != nil {
		return // The call is denied all the same.
	}
	defer handle.Close()
	// Only while the path still names this very file, a regular one with no
	// other name: a link swapped in after the check is never written through.
	opened, err := handle.Stat()
	named, namedErr := os.Lstat(file)
	if err == nil && namedErr == nil && opened.Mode().IsRegular() && named.Mode().IsRegular() && os.SameFile(opened, named) && linkCount(opened) == 1 {
		_, _ = handle.WriteString(line.String())
	}
}

// beforeAutoRequestOpen runs between the check of the request file and its
// opening; a test swaps a link in there.
var beforeAutoRequestOpen = func(string) {}

// linkCount is the number of names of a file where the system reports it (the
// Nlink of a POSIX stat), else 1.
func linkCount(info os.FileInfo) uint64 {
	value := reflect.Indirect(reflect.ValueOf(info.Sys()))
	if value.Kind() == reflect.Struct {
		if field := value.FieldByName("Nlink"); field.IsValid() && field.CanUint() {
			return field.Uint()
		}
	}
	return 1
}

// applyAutoRun applies the policy to a turn its conductor marked with the
// run's directory. An advisory ask leaves only its advisory, so the host's own
// permissions decide the call; a critical one runs only when the user approved
// this exact call for the turn, and is otherwise denied and left as a request
// in the run's directory, where the run stops for the user. A deny never
// changes.
func applyAutoRun(out []byte, advisory bool, input *preToolUseInput, stdin []byte, session string) []byte {
	_, decision, reason, ok := decodeDecision(out)
	if !ok || decision != "ask" {
		return out
	}
	if advisory {
		notice, err := json.Marshal(struct {
			SystemMessage string `json:"systemMessage"`
		}{"[ospec advisory] " + reason})
		if err != nil {
			return noDecision
		}
		return notice
	}
	var raw struct {
		ToolInput json.RawMessage `json:"tool_input"`
	}
	_ = json.Unmarshal(stdin, &raw)
	toolInput := map[string]interface{}{}
	if json.Unmarshal(raw.ToolInput, &toolInput) != nil || toolInput == nil {
		toolInput = map[string]interface{}{}
		raw.ToolInput = json.RawMessage("{}")
	}
	key := callKey(input.ToolName, toolInput)
	for _, approved := range strings.Split(os.Getenv(autoAllowEnv), ",") {
		if strings.TrimSpace(approved) == key {
			return makeDecision("allow", autoApprovedReason)
		}
	}
	recordAutoRequest(session, autoRequest{Tool: input.ToolName, Input: raw.ToolInput, Reason: reason})
	return makeDecision("deny", autoDenyReason(reason))
}

func (h *preToolUseHandler) Run(stdin []byte) ([]byte, int) {
	session := os.Getenv(autoSessionEnv)
	var input preToolUseInput
	if err := json.Unmarshal(stdin, &input); err != nil {
		// An automatic run has no user to ask: the call is denied.
		decision := "ask"
		if session != "" {
			decision = "deny"
		}
		return makeDecision(decision,
			"The safety hook could not inspect this tool call: "+err.Error()), 0
	}
	out, code, advisory := h.run(&input, stdin)
	if session != "" {
		return applyAutoRun(out, advisory, &input, stdin, session), code
	}
	return applyPermissionMode(out, input.PermissionMode), code
}

// run returns the decision, its exit code and whether an ask only advises (a
// commit with uncommitted changes or spec drift): such an ask never hides a
// later critical one, and an automatic run goes on with its advisory. Any
// other ask guards something critical.
func (h *preToolUseHandler) run(input *preToolUseInput, stdin []byte) ([]byte, int, bool) {
	cmds := extractCommands(input)
	if claudeWorker(input.AgentType) && (input.ToolName == "Agent" || input.ToolName == "Task" || input.ToolName == "Workflow" ||
		slices.ContainsFunc(cmds, func(cmd string) bool { return reservedShell(cmd, 0) })) {
		return makeDecision("deny", workerReason), 0, false
	}
	posix := readByPosixShell(input.ToolName)
	var texts []string
	// The first advisory ask, answered only when no later step asks for
	// something critical.
	var advisory []byte
	// Hard command denials precede all advisories, including secret reads.
	for _, cmd := range cmds {
		read := ruleTexts(cmd, posix, 0)
		texts = append(texts, read...)
		for _, text := range read {
			if action, reason := rules.Evaluate(text); action == "deny" {
				return makeDecision("deny", reason), 0, false
			}
		}
		if reason := checkCommitAttribution(cmd, ""); reason != "" {
			return makeDecision("deny", reason), 0, false
		}
	}
	if writesCLIOwnedFile(input.ToolName, stdin, cmds) {
		return makeDecision("deny", cliOwnedReason), 0, false
	}

	if os.Getenv("DISABLE_AGENT_SHIELD") != "true" {
		var rawInput struct {
			ToolInput map[string]interface{} `json:"tool_input"`
		}
		_ = json.Unmarshal(stdin, &rawInput)

		paths := extractPaths(rawInput.ToolInput)
		for _, declared := range collectKeyedStrings(rawInput.ToolInput, declaredPathKeys) {
			if absolute, err := filepath.Abs(declared); err == nil {
				paths = append(paths, absolute)
			}
		}
		for _, cmd := range cmds {
			for _, file := range shellReadFiles(cmd, shellFileExists) {
				if absolute, err := filepath.Abs(expandHome(file)); err == nil {
					paths = append(paths, absolute)
				}
			}
		}
		// A shell command is denied when it reads such a file, or when any of
		// its words names an SSH private key, except in the commands that use
		// the key without printing it.
		// A directory is not a key file, whatever its name (`id_service/`).
		classify := func(filePath string) *sensitiveFileClass {
			return classifySensitivePath(filePath, shellDirectoryExists(filePath))
		}
		denied := false
		for _, filePath := range paths {
			if class := classify(filePath); class != nil && class.action == "deny" {
				denied = true
			}
		}
		for _, cmd := range cmds {
			denied = denied || namesDeniedFile(cmd, shellFileExists, shellDirectoryExists)
		}
		if denied {
			return makeDecision("deny", "Acceso denegado: El archivo es una clave privada o configuración sensible del sistema y no puede ser leído por el agente."), 0, false
		}
		bodies := collectKeyedStrings(rawInput.ToolInput, contentKeys)
		// A redaction marker copied back over a file that keeps real secrets
		// would destroy them: a hard denial, never degraded.
		var targets []string
		for _, body := range bodies {
			if containsRedactionMarker(body) {
				targets = append(targets, collectKeyedStrings(rawInput.ToolInput, declaredPathKeys)...)
				break
			}
		}
		for _, cmd := range cmds {
			if containsRedactionMarker(cmd) {
				for _, operand := range shellOperandSeparatorRe.Split(cmd, -1) {
					if operand != "" {
						targets = append(targets, operand)
					}
				}
			}
		}
		for _, target := range targets {
			if absolute, err := filepath.Abs(target); err == nil && fileHoldsSecrets(absolute) {
				return makeDecision("deny", markerOverwriteReason), 0, false
			}
		}
		// With output redaction (the launcher's --output-redaction flag) the
		// model only ever sees the redacted result of a read tool, so a read
		// whose redacted content leaves nothing to ask about needs no prompt
		// (readCoveredByRedaction). A shell command keeps it: its output may
		// leave the machine instead of reaching the model.
		readsRedacted := os.Getenv("OSPEC_OUTPUT_REDACTION") == "1" &&
			os.Getenv("DISABLE_SECRET_REDACTION") != "true" &&
			len(cmds) == 0 &&
			isReadTool(input.ToolName)
		named := map[string]bool{}
		for _, key := range postToolUsePathKeys {
			if file, ok := rawInput.ToolInput[key].(string); ok {
				if absolute, err := filepath.Abs(file); err == nil {
					named[absolute] = true
				}
			}
		}
		for _, filePath := range paths {
			if readsRedacted && readCoveredByRedaction(filePath, named[filePath]) {
				continue
			}
			// Bloqueo/advertencia por nombre de archivo (secretscan.go)
			if class := classify(filePath); class != nil {
				return makeDecision("ask", "Advertencia de seguridad: Se detectó un posible archivo de entorno o secreto. ¿Está seguro de permitir su lectura?"), 0, false
			}

			// Escaneo de contenido (tokens conocidos + credenciales genéricas)
			if matched, _ := scanFileForSecrets(filePath); matched {
				return makeDecision("ask", "Advertencia de seguridad: El contenido de este archivo parece contener credenciales o tokens. ¿Está seguro de permitir su lectura?"), 0, false
			}
		}
		for _, body := range bodies {
			if matched, _ := scanContentForSecrets(body); matched {
				return makeDecision("ask", "Advertencia de seguridad: El contenido de este archivo parece contener credenciales o tokens. ¿Está seguro de permitir su lectura?"), 0, false
			}
		}
	}

	// Step 5b — Git collaboration guard: fires only for git commit commands;
	// file-write tools no longer trigger it on their own.
	if isRiskyAction(texts) {
		var fields map[string]json.RawMessage
		var cwd string
		_ = json.Unmarshal(stdin, &fields)
		_ = json.Unmarshal(fields["cwd"], &cwd)
		ctx, cancel := gitContext(resolveCwd(cwd))
		defer cancel()
		if os.Getenv("DISABLE_GIT_COLLABORATION_GUARD") != "true" {
			gs := resolveGitState(ctx)
			onDefault := gs.DefaultBranch != nil && gs.CurrentBranch != nil &&
				*gs.DefaultBranch == *gs.CurrentBranch
			if onDefault || (gs.Dirty != nil && *gs.Dirty) {
				branchName := ""
				if gs.CurrentBranch != nil {
					branchName = *gs.CurrentBranch
				}
				text := composeAdvisory(onDefault, gs.Dirty, branchName)
				// A commit on the default branch is critical; one with
				// uncommitted changes only advises.
				if onDefault {
					return makeDecision("ask", text), 0, false
				}
				if advisory == nil {
					advisory = makeDecision("ask", text)
				}
			}
		}
		if advisory == nil && os.Getenv("DISABLE_SPEC_DRIFT_GUARD") != "true" {
			if spec := readSpecAdvisory(ctx, "commit", nil); spec.Message != "" {
				advisory = makeDecision("ask", spec.Message)
			}
		}
	}

	// No commands present — no objection, so no decision (OSP-017).
	// Step 5b only ever fires for commands matching `git commit`, so tools with
	// no command payload (Edit, Write, etc.) always fall through to here.
	if len(cmds) == 0 {
		return advisory, 0, advisory != nil
	}

	// Step 6 — ASK rules (only if no deny or guard match).
	for _, text := range texts {
		action, reason := rules.Evaluate(text)
		if action == "ask" {
			return makeDecision("ask", reason), 0, false
		}
	}

	return advisory, 0, advisory != nil
}
