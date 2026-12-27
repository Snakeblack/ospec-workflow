// Tests over the corpus of the secret guards (E1.92, E1.95), shared with
// scripts/hooks/lib/secret-guards.corpus.test.js (Go/JS parity).
package hooks

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

const secretGuardsCorpus = "../testdata/secret-guards/cases.json"

func TestSecretGuards_SharedCorpus(t *testing.T) {
	data, err := os.ReadFile(secretGuardsCorpus)
	if err != nil {
		t.Fatal(err)
	}
	var corpus struct {
		Content []struct {
			Name      string   `json:"name"`
			Input     string   `json:"input"`
			Scanner   string   `json:"scanner"`
			Redaction []string `json:"redaction"`
			Config    []string `json:"config"`
		} `json:"content"`
		Files []struct {
			Path   string `json:"path"`
			Config bool   `json:"config"`
			Deny   bool   `json:"deny"`
		} `json:"files"`
		Shell []struct {
			Directory string    `json:"directory"`
			Name      string    `json:"name"`
			Command   string    `json:"command"`
			Deny      bool      `json:"deny"`
			Reads     *[]string `json:"reads"`
		} `json:"shell"`
		Read []struct {
			Name    string `json:"name"`
			File    string `json:"file"`
			Input   string `json:"input"`
			Covered bool   `json:"covered"`
		} `json:"read"`
	}
	if err := json.Unmarshal(data, &corpus); err != nil {
		t.Fatal(err)
	}
	if len(corpus.Content) == 0 || len(corpus.Files) == 0 || len(corpus.Shell) == 0 || len(corpus.Read) == 0 {
		t.Fatal("empty corpus")
	}
	for _, tc := range corpus.Content {
		input := expandCorpus(tc.Input)
		if _, patternID := scanContentForSecrets(input); patternID != tc.Scanner {
			t.Errorf("%s: scanner %q, want %q", tc.Name, patternID, tc.Scanner)
		}
		if _, kinds := redactSecrets(input, redactOptions{}); len(kinds) != 0 || len(tc.Redaction) != 0 {
			if !reflect.DeepEqual(kinds, tc.Redaction) {
				t.Errorf("%s: redaction %v, want %v", tc.Name, kinds, tc.Redaction)
			}
		}
		// In a configuration file the redaction sees more; without the
		// field, the same as in normal mode.
		config := tc.Config
		if config == nil {
			config = tc.Redaction
		}
		if _, kinds := redactSecrets(input, redactOptions{configFile: true}); len(kinds) != 0 || len(config) != 0 {
			if !reflect.DeepEqual(kinds, config) {
				t.Errorf("%s: config file %v, want %v", tc.Name, kinds, config)
			}
		}
	}
	for _, tc := range corpus.Files {
		if got := isConfigFile(tc.Path); got != tc.Config {
			t.Errorf("%s: config %v, want %v", tc.Path, got, tc.Config)
		}
		class := classifySensitiveFile(tc.Path)
		if got := class != nil && class.action == "deny"; got != tc.Deny {
			t.Errorf("%s: deny %v, want %v", tc.Path, got, tc.Deny)
		}
	}
	for _, tc := range corpus.Shell {
		isDirectory := func(file string) bool { return tc.Directory != "" && file == tc.Directory }
		if got := namesDeniedFile(tc.Command, nil, isDirectory); got != tc.Deny {
			t.Errorf("%s: deny %v, want %v", tc.Name, got, tc.Deny)
		}
		if tc.Reads != nil {
			if got := shellReadFiles(tc.Command, nil); len(got) != 0 || len(*tc.Reads) != 0 {
				if !reflect.DeepEqual(got, *tc.Reads) {
					t.Errorf("%s: reads %v, want %v", tc.Name, got, *tc.Reads)
				}
			}
		}
	}
	// The read exemption of a file a path key names: the redaction runs in
	// the mode of the file, and a placeholder or letters-only password counts
	// only in a file sensitive by name.
	for _, tc := range corpus.Read {
		options := redactOptionsFor([]string{tc.File}, nil)
		if got := isCoveredByRedaction(expandCorpus(tc.Input), options, options.sensitiveFile); got != tc.Covered {
			t.Errorf("%s: covered %v, want %v", tc.Name, got, tc.Covered)
		}
	}
}
