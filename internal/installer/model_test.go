package installer

import (
	"encoding/json"
	"strings"
	"testing"
)

func tiers(values map[string]string, fallback map[string]string) []Tier {
	out := []Tier{}
	for _, id := range []string{"premium", "default", "cheap"} {
		out = append(out, Tier{ID: id, Agents: []string{id + "-agent"}, Value: values[id], Fallback: fallback[id]})
	}
	return out
}

func TestTypingAssignsTheFocusedTierOnly(t *testing.T) {
	plan := Plan{Version: 3, Targets: []Target{{ID: "codex", Tiers: tiers(nil, nil)}}}
	m := NewModel(plan)
	m.handleKey("enter")
	m.handleKey("enter")
	if m.screen != modelsScreen {
		t.Fatalf("screen=%v, want models", m.screen)
	}
	// q, j and k are part of a name here, never navigation or quit.
	for _, key := range []string{"g", "p", "t", "-", "q", "j", "k"} {
		m.handleKey(key)
	}
	m.handleKey("backspace")
	m.handleKey("down")
	m.handleKey("x")
	got := m.Models()
	if got["premium"] != "gpt-qj" || got["default"] != "x" || got["cheap"] != "" {
		t.Fatalf("models=%#v", got)
	}
}

func TestBackspaceRemovesWholeRunesAndCtrlUClears(t *testing.T) {
	plan := Plan{Version: 3, Targets: []Target{{ID: "opencode", Tiers: tiers(map[string]string{"premium": "zoë"}, nil)}}}
	m := NewModel(plan)
	m.handleKey("enter")
	m.handleKey("enter")
	m.handleKey("backspace")
	if got := m.Models()["premium"]; got != "zo" {
		t.Fatalf("after backspace=%q", got)
	}
	m.handleKey("ñ")
	if got := m.Models()["premium"]; got != "zoñ" {
		t.Fatalf("a non-ASCII rune is typed: %q", got)
	}
	m.handleKey("ctrl+u")
	if got := m.Models()["premium"]; got != "" {
		t.Fatalf("after ctrl+u=%q", got)
	}
}

func TestBackRetainsTypedModels(t *testing.T) {
	plan := Plan{Version: 3, Targets: []Target{{ID: "cursor", Tiers: tiers(map[string]string{"cheap": "composer"}, nil)}}}
	m := NewModel(plan)
	for _, key := range []string{"enter", "enter", "a", "enter"} {
		m.handleKey(key)
	}
	if m.screen != reviewScreen {
		t.Fatalf("screen=%v", m.screen)
	}
	m.back()
	m.back()
	m.handleKey("enter")
	if got := m.Models(); got["premium"] != "a" || got["cheap"] != "composer" {
		t.Fatalf("models lost on Back: %#v", got)
	}
}

func TestInstallRequestCarriesEveryTierTrimmed(t *testing.T) {
	plan := Plan{Version: 3, Targets: []Target{{ID: "claude", Tiers: tiers(map[string]string{"premium": " fable "}, map[string]string{"premium": "opus", "default": "sonnet", "cheap": "haiku"})}}}
	m := NewModel(plan)
	for _, key := range []string{"enter", "enter", "enter", "right", "enter"} {
		m.handleKey(key)
	}
	request, ok := m.InstallRequest()
	if !ok || request.Target != "claude" {
		t.Fatalf("request=%#v ok=%v", request, ok)
	}
	want := map[string]string{"premium": "fable", "default": "", "cheap": ""}
	for tier, value := range want {
		if request.Models[tier] != value {
			t.Fatalf("models=%#v, want %#v", request.Models, want)
		}
	}
}

func TestInheritedTargetSkipsModelsAndSendsNone(t *testing.T) {
	plan := Plan{Version: 3, Targets: []Target{{ID: "antigravity", Inherited: true}}}
	m := NewModel(plan)
	for _, key := range []string{"enter", "enter"} {
		m.handleKey(key)
	}
	if m.screen != reviewScreen {
		t.Fatalf("screen=%v, want review", m.screen)
	}
	m.handleKey("right")
	m.handleKey("enter")
	request, _ := m.InstallRequest()
	payload, _ := json.Marshal(request)
	if strings.Contains(string(payload), "models") {
		t.Fatalf("payload=%s", payload)
	}
	m.screen = reviewScreen
	m.back()
	if m.screen != targetsScreen {
		t.Fatalf("Back from an inherited review goes to targets, got %v", m.screen)
	}
}

func TestReviewTogglesOptionalPackagesIntoTheRequest(t *testing.T) {
	plan := Plan{Version: 3, Packages: []Package{{ID: "sdd", Label: "Modo SDD"}, {ID: "extras", Label: "Extras"}}, Targets: []Target{{ID: "antigravity", Inherited: true}}}
	m := NewModel(plan)
	m.handleKey("enter")
	m.handleKey("enter")
	if m.screen != reviewScreen {
		t.Fatalf("screen=%v", m.screen)
	}
	m.handleKey("2")
	m.handleKey("1")
	m.handleKey("2")
	m.handleKey("9")
	m.handleKey("right")
	if m.handleKey("enter") != installAction {
		t.Fatal("install was not requested")
	}
	request, ok := m.InstallRequest()
	if !ok || len(request.Packages) != 1 || request.Packages[0] != "sdd" {
		t.Fatalf("packages=%v", request.Packages)
	}
}

func TestRequestWithoutPackagesKeepsTheInstallerDefault(t *testing.T) {
	plan := Plan{Version: 3, Packages: []Package{{ID: "sdd", Label: "Modo SDD"}}, Targets: []Target{{ID: "antigravity", Inherited: true}}}
	m := NewModel(plan)
	for _, key := range []string{"enter", "enter", "right", "enter"} {
		m.handleKey(key)
	}
	request, _ := m.InstallRequest()
	payload, _ := json.Marshal(request)
	if strings.Contains(string(payload), "packages") {
		t.Fatalf("payload=%s", payload)
	}
}

func TestProfilesFlowCreateEditActivateDeleteAndNeverMax(t *testing.T) {
	plan := Plan{
		Version:       3,
		ActiveProfile: "inferido",
		ProfilesFile:  "/home/u/.config/ospec/profiles.yaml",
		Targets:       []Target{{ID: "claude", Label: "Claude", Tiers: tiers(nil, nil)}},
	}
	m := NewModel(plan)

	// Open Perfiles de agentes from menuScreen.
	m.handleKey("down")
	m.handleKey("enter")
	if m.screen != profilesScreen {
		t.Fatalf("screen=%v, want profiles", m.screen)
	}

	// Reserved inferido cannot be edited or deleted.
	m.handleKey("e")
	if m.screen != profilesScreen || !strings.Contains(m.profileError, "reservado") {
		t.Fatalf("editing inferido must fail inline, screen=%v err=%q", m.screen, m.profileError)
	}
	m.handleKey("d")
	if !strings.Contains(m.profileError, "reservado") {
		t.Fatalf("deleting inferido must fail inline, err=%q", m.profileError)
	}

	// Create new profile: reject reserved and invalid names, accept kebab-case.
	m.handleKey("n")
	if m.screen != profileNameScreen {
		t.Fatalf("screen=%v, want profileName", m.screen)
	}
	for _, r := range "inferido" {
		m.handleKey(string(r))
	}
	m.handleKey("enter")
	if m.screen != profileNameScreen || !strings.Contains(m.profileError, "reservado") {
		t.Fatalf("reserved name must be rejected, err=%q", m.profileError)
	}
	m.handleKey("ctrl+u")
	for _, r := range "Bad Name" {
		m.handleKey(string(r))
	}
	m.handleKey("enter")
	if m.screen != profileNameScreen || !strings.Contains(m.profileError, "kebab-case") {
		t.Fatalf("non-kebab name must be rejected, err=%q", m.profileError)
	}
	m.handleKey("ctrl+u")
	for _, r := range "rapido" {
		m.handleKey(string(r))
	}
	m.handleKey("enter")
	if m.screen != profileEditScreen {
		t.Fatalf("screen=%v, want profileEdit", m.screen)
	}

	// Set explorer model "haiku" and effort "low", worker effort "xhigh" (verify cycling never produces "max").
	for _, r := range "haiku" {
		m.handleKey(string(r))
	}
	m.handleKey("down")  // explorer effort
	m.handleKey("right") // low
	m.handleKey("down")  // worker model
	m.handleKey("down")  // worker effort
	seen := map[string]bool{}
	for i := 0; i < 6; i++ {
		m.handleKey("right")
		val := m.profileDraft["worker"].Effort
		if val == "max" {
			t.Fatal("effort cycling must never offer max")
		}
		seen[val] = true
	}
	if !seen["low"] || !seen["medium"] || !seen["high"] || !seen["xhigh"] || !seen[""] {
		t.Fatalf("expected inferido..xhigh cycle, saw %#v", seen)
	}
	// Cycle to xhigh (left from current "low" -> "" -> "xhigh").
	m.handleKey("left")
	m.handleKey("left")
	if got := m.profileDraft["worker"].Effort; got != "xhigh" {
		t.Fatalf("worker effort=%q, want xhigh", got)
	}

	// Save & activate returns to profilesScreen.
	m.handleKey("enter")
	if m.screen != profilesScreen || m.activeProfileName() != "rapido" {
		t.Fatalf("after save: screen=%v active=%q", m.screen, m.activeProfileName())
	}

	// Going back to menu and installing carries the active profile.
	m.handleKey("esc")
	m.handleKey("up")
	for _, key := range []string{"enter", "enter", "enter", "right", "enter"} {
		m.handleKey(key)
	}
	req, ok := m.InstallRequest()
	if !ok || req.Profile != "rapido" {
		t.Fatalf("install request=%#v ok=%v", req, ok)
	}

	// Deleting active profile resets active back to inferido.
	m = NewModel(plan)
	m.handleKey("down")
	m.handleKey("enter")
	m.handleKey("n")
	for _, r := range "temp" {
		m.handleKey(string(r))
	}
	m.handleKey("enter")
	m.handleKey("enter")
	if m.activeProfileName() != "temp" {
		t.Fatalf("expected temp active, got %q", m.activeProfileName())
	}
	m.handleKey("d")
	if m.activeProfileName() != "inferido" {
		t.Fatalf("deleting active profile must reset to inferido, got %q", m.activeProfileName())
	}
}
