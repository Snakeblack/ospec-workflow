// Tests for secretscan.go — clasificación de archivos sensibles y escaneo de
// contenido en busca de credenciales. Los casos espejan
// scripts/hooks/lib/secret-scan.test.js (contrato de paridad Go/JS).
package hooks

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// ---------------------------------------------------------------------------
// classifySensitiveFile
// ---------------------------------------------------------------------------

func TestClassifySensitiveFile_Deny(t *testing.T) {
	cases := []struct {
		path string
		kind string
	}{
		{filepath.Join("home", ".ssh", "id_rsa"), "private-key"},
		{filepath.Join("home", ".ssh", "id_ecdsa"), "private-key"},
		{filepath.Join("home", ".ssh", "id_ed25519"), "private-key"},
		{filepath.Join("home", ".ssh", "id_deploy.pem"), "private-key"},
		{filepath.Join("home", ".ssh", "id_deploy.key"), "private-key"},
		{filepath.Join("repo", "server.key"), "private-key"},
		{filepath.Join("repo", ".git", "config"), "git-config"},
		{filepath.Join("home", ".npmrc"), "npmrc"},
	}
	for _, tc := range cases {
		got := classifySensitiveFile(tc.path)
		if got == nil || got.action != "deny" || got.kind != tc.kind {
			t.Errorf("classifySensitiveFile(%q) = %+v, want deny/%s", tc.path, got, tc.kind)
		}
	}
}

func TestClassifySensitiveFile_Ask(t *testing.T) {
	cases := []struct {
		path string
		kind string
	}{
		{filepath.Join("repo", ".env"), "env-file"},
		{filepath.Join("repo", ".env.local"), "env-file"},
		{filepath.Join("repo", ".env.production"), "env-file"},
		{filepath.Join("repo", "secrets.json"), "secrets-file"},
		{filepath.Join("repo", "credentials"), "secrets-file"},
	}
	for _, tc := range cases {
		got := classifySensitiveFile(tc.path)
		if got == nil || got.action != "ask" || got.kind != tc.kind {
			t.Errorf("classifySensitiveFile(%q) = %+v, want ask/%s", tc.path, got, tc.kind)
		}
	}
}

func TestClassifySensitiveFile_Nil(t *testing.T) {
	for _, p := range []string{
		filepath.Join("repo", "index.js"),
		filepath.Join("repo", "README.md"),
		filepath.Join("repo", "config.yaml"),
		filepath.Join("repo", "id_card.md"),
		filepath.Join("repo", "environment.ts"),
		filepath.Join("repo", "nginx", "config"),
		filepath.Join("repo", "server.pem"),
		filepath.Join("repo", "public.pem"),
	} {
		if got := classifySensitiveFile(p); got != nil {
			t.Errorf("classifySensitiveFile(%q) = %+v, want nil", p, got)
		}
	}
}

// ---------------------------------------------------------------------------
// scanContentForSecrets — tokens conocidos
// ---------------------------------------------------------------------------

// Los ejemplos con forma de secreto de este fichero van por partes: escritos de
// una pieza, el guard preguntaría antes de leerlo (scripts/repo-secret-scan.test.js).

func TestScanContent_KnownTokens(t *testing.T) {
	cases := []struct {
		id      string
		content string
	}{
		{"openai-api-key", "const k = 'sk-" + strings.Repeat("a", 48) + "';"},
		{"google-api-key", "key=AIzaSy" + strings.Repeat("B", 33)},
		{"aws-access-key", "AWS_KEY=AKIA" + strings.Repeat("Z", 16)},
		{"slack-token", "token xoxb" + "-1234567890abcd"},
		{"jwt", "Bearer eyJhbGciOiJIUzI1NiJ9" + ".eyJzdWIiOiIxIn0.abc123-_"},
		// Construidos en tiempo de ejecución: un literal con formato real
		// activaría el push protection de GitHub.
		{"github-fine-grained-token", "token: github_pat_" + strings.Repeat("A1b", 7) + "C_" + strings.Repeat("x9Y", 19) + "Zq"},
		{"anthropic-api-key", "ANTHROPIC_API_KEY=sk-ant-api03-" + strings.Repeat("Ab9_-", 19) + "AA"},
		{"openai-project-key", "OPENAI_API_KEY=sk-proj-" + strings.Repeat("Qw3-_e", 10)},
	}
	for _, kind := range []string{"p", "o", "u", "s", "r"} {
		cases = append(cases, struct {
			id      string
			content string
		}{"github-token", "GH_TOKEN=gh" + kind + "_" + strings.Repeat("aB3", 12)})
	}
	for _, tc := range cases {
		matched, patternID := scanContentForSecrets(tc.content)
		if !matched || patternID != tc.id {
			t.Errorf("scanContentForSecrets(%q) = (%v, %q), want (true, %q)", tc.content, matched, patternID, tc.id)
		}
	}
}

func TestScanContent_TokenPrefixesWithoutValidBody(t *testing.T) {
	for _, content := range []string{
		"ghp_short",
		"see the sk-project-plan document",
		"prefixghp_" + strings.Repeat("aB3", 12),
		"ghp_" + strings.Repeat("aB3", 12) + "x",
		"sk-ant-api03-short",
		"github_pat_tooShort",
	} {
		if matched, patternID := scanContentForSecrets(content); matched {
			t.Errorf("scanContentForSecrets(%q) = (true, %q), want no match", content, patternID)
		}
	}
}

// ---------------------------------------------------------------------------
// scanContentForSecrets — credencial genérica (verdaderos positivos)
// ---------------------------------------------------------------------------

func TestScanContent_GenericTruePositives(t *testing.T) {
	for _, content := range []string{
		`password` + `: "superSecretAdmin123"`,
		`db_password` + ` = "superSecretAdmin123"`,
		`api_key` + ` = 'abcdef123456'`,
		`token` + `: "abcdef123456"`,
		`contraseña` + ` = "miClaveSegura"`,
		// Una clave generada tiene forma de secreto: se construye en ejecución.
		`private_key: "` + strings.Repeat("0x4c0883a6", 4) + `"`,
		`SECRET` + `="deploy-secret-value"`,
	} {
		matched, patternID := scanContentForSecrets(content)
		if !matched || patternID != "generic-credential" {
			t.Errorf("scanContentForSecrets(%q) = (%v, %q), want (true, generic-credential)", content, matched, patternID)
		}
	}
}

// ---------------------------------------------------------------------------
// scanContentForSecrets — falsos positivos que NO deben disparar
// ---------------------------------------------------------------------------

func TestScanContent_FalsePositivesDoNotFire(t *testing.T) {
	for _, content := range []string{
		// Keyword como substring de otra palabra (línea única)
		`monkey: "bananabanana"`,
		`turkey = "deliciosa comida"`,
		`compass: "north-north-west"`,
		// Keyword y valor entre comillas en líneas distintas (docs/markdown)
		"Key rule: inject compact rules text when available.\n\nSee \"skills/angular/SKILL.md\" for details.",
		"The token budget advisor\nuses \"150k-token\" thresholds.",
		// Valor demasiado corto
		`secret = "short"`,
		// Sin comillas
		`password = superSecretAdmin123`,
		// Vacío
		"",
	} {
		if matched, patternID := scanContentForSecrets(content); matched {
			t.Errorf("scanContentForSecrets(%q) = (true, %q), want no match", content, patternID)
		}
	}
}

func privateKeyHeader(label string) string {
	return "-----BEGIN " + label + "PRIVATE KEY-----"
}

func TestScanContent_PrivateKeyHeader(t *testing.T) {
	for _, content := range []string{
		privateKeyHeader("") + "\nabc\n-----END PRIVATE KEY-----",
		privateKeyHeader("RSA "),
		privateKeyHeader("OPENSSH "),
		privateKeyHeader("EC "),
	} {
		matched, patternID := scanContentForSecrets(content)
		if !matched || patternID != "private-key-header" {
			t.Errorf("scanContentForSecrets(%q) = (%v, %q), want private-key-header", content, matched, patternID)
		}
	}
	if matched, patternID := scanContentForSecrets("-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----"); matched {
		t.Errorf("certificate matched as %q", patternID)
	}
}

func TestScanContent_KeywordAtLineStartFires(t *testing.T) {
	if matched, _ := scanContentForSecrets("línea uno\npassword: \"superSecretAdmin123\""); !matched {
		t.Error("keyword al inicio de línea posterior debe disparar")
	}
}

// ---------------------------------------------------------------------------
// scanFileForSecrets
// ---------------------------------------------------------------------------

func TestScanFile_MatchAndClean(t *testing.T) {
	dir := t.TempDir()

	dirty := filepath.Join(dir, "dirty.txt")
	if err := os.WriteFile(dirty, []byte(`db_password`+` = "superSecretAdmin123"`), 0o644); err != nil {
		t.Fatal(err)
	}
	if matched, _ := scanFileForSecrets(dirty); !matched {
		t.Error("archivo con credencial debe disparar")
	}

	clean := filepath.Join(dir, "clean.txt")
	if err := os.WriteFile(clean, []byte("console.log('hola mundo');"), 0o644); err != nil {
		t.Fatal(err)
	}
	if matched, _ := scanFileForSecrets(clean); matched {
		t.Error("archivo limpio no debe disparar")
	}
}

func TestScanFile_UnreadableAndTooLarge(t *testing.T) {
	if matched, _ := scanFileForSecrets(filepath.Join(t.TempDir(), "no-existe")); matched {
		t.Error("archivo inexistente no debe disparar ni fallar")
	}

	big := filepath.Join(t.TempDir(), "big.txt")
	if err := os.WriteFile(big, []byte(strings.Repeat("x", maxScanSizeBytes+1)), 0o644); err != nil {
		t.Fatal(err)
	}
	if matched, _ := scanFileForSecrets(big); matched {
		t.Error("archivo mayor al límite debe omitirse")
	}
}

func TestMaxScanSizeBytes_ParityContract(t *testing.T) {
	if maxScanSizeBytes != 1024*1024 {
		t.Errorf("maxScanSizeBytes = %d, want 1MB (contrato de paridad con JS)", maxScanSizeBytes)
	}
}

func TestKeyWordClass(t *testing.T) {
	for name, want := range map[string]string{
		"password": "human", "dbPassword": "human", "DB_PASSWD": "human", "client-secret": "human", "contraseña": "human",
		"db_pass": "human", "pass": "machine", "accessToken": "machine", "API_KEY": "machine", "apikey": "machine",
		"private_key": "machine", "storage_account_key": "machine", "pwd": "machine", "credentials": "machine",
		"jwt_key": "machine", "key": "generic", "STORAGE_KEY": "unqualified", "azure_openai_key": "unqualified",
		"sortKey": "", "cache_key": "", "publicKey": "",
		"monkey": "", "compass": "", "keyword": "", "max_tokens": "", "passwordField": "",
	} {
		words := keyWords(name)
		if got := keyWordClass(words, len(words)-1); got != want {
			t.Errorf("keyWordClass(%q) = %q, want %q", name, got, want)
		}
	}
}

func TestFindGenericCredentials_NestedAssignment(t *testing.T) {
	// Por partes: la línea entera tendría la forma que el pre-commit bloquea.
	inner := strings.Join([]string{"password", "=", "'" + strings.Repeat("hunter", 2) + "'"}, " ")
	got := findGenericCredentials(`title = "the ` + inner + `"`)
	if len(got) != 1 || got[0] != inner {
		t.Fatalf("got %q", got)
	}
}
