package installer

import (
	"context"
	"regexp"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

type screen uint8

const (
	menuScreen screen = iota
	targetsScreen
	modelsScreen
	reviewScreen
	installingScreen
	profilesScreen
	profileNameScreen
	profileEditScreen
)

type action uint8

const (
	noAction action = iota
	quitAction
	installAction
)

const inferredProfile = "inferido"

var (
	profileNamePattern   = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	defaultProfileRoles  = []ProfileRole{{ID: "explorer", Label: "Explorador", Description: "idd-explorer"}, {ID: "worker", Label: "Worker", Description: "idd-worker"}, {ID: "reviewers", Label: "Revisores", Description: "review-trust, review-correction…"}}
	defaultProfileEffort = []string{inferredProfile, "low", "medium", "high", "xhigh"}
)

// ProfileHandler persists a profile mutation and returns the updated plan.
type ProfileHandler func(ProfileRequest) (Plan, error)

// Model owns navigation only. It never interprets a model name: the text the
// user types for each tier or role travels unchanged to the adapter, which saves it.
type Model struct {
	plan                          Plan
	screen                        screen
	menuIndex                     int
	targetIndex, tierIndex        int
	profileIndex                  int
	profileFieldIndex             int
	profileNameInput              string
	profileEditingName            string
	profileDraft                  map[string]RoleConfig
	profileStatus                 string
	profileError                  string
	width, height                 int
	reviewBackFocused, installing bool
	values                        map[string]map[string]string
	packages                      map[string]bool
	onProfile                     ProfileHandler
}

func NewModel(plan Plan) Model {
	m := Model{
		plan:              plan,
		width:             80,
		height:            24,
		reviewBackFocused: true,
		values:            map[string]map[string]string{},
		packages:          map[string]bool{},
		profileDraft:      map[string]RoleConfig{},
	}
	m.syncPlanValues()
	return m
}

// NewModelWithClient wires profile mutations directly to the adapter client.
func NewModelWithClient(plan Plan, client *Client) Model {
	m := NewModel(plan)
	if client != nil {
		m.onProfile = func(req ProfileRequest) (Plan, error) {
			return client.Profile(context.Background(), req)
		}
	}
	return m
}

// WithProfileHandler attaches a custom persistence callback (used in tests).
func (m Model) WithProfileHandler(handler ProfileHandler) Model {
	m.onProfile = handler
	return m
}

func (m *Model) syncPlanValues() {
	for _, target := range m.plan.Targets {
		if m.values[target.ID] == nil {
			m.values[target.ID] = map[string]string{}
			for _, tier := range target.Tiers {
				m.values[target.ID][tier.ID] = tier.Value
			}
		}
	}
	if len(m.plan.Profiles) == 0 {
		m.plan.Profiles = []Profile{{Name: inferredProfile, Builtin: true, Roles: map[string]RoleConfig{}}}
	}
	if len(m.plan.ProfileRoles) == 0 {
		m.plan.ProfileRoles = append([]ProfileRole(nil), defaultProfileRoles...)
	}
	if len(m.plan.ProfileEfforts) == 0 {
		m.plan.ProfileEfforts = append([]string(nil), defaultProfileEffort...)
	}
}

func (m Model) activeProfileName() string {
	if m.plan.ActiveProfile == "" {
		return inferredProfile
	}
	return m.plan.ActiveProfile
}

func (m *Model) handleKey(key string) action {
	typingScreen := m.screen == modelsScreen || m.screen == profileNameScreen || (m.screen == profileEditScreen && m.profileFieldIndex%2 == 0)
	if key == "ctrl+c" || (key == "q" && !typingScreen) {
		return quitAction
	}
	if key == "esc" {
		m.back()
		return noAction
	}
	switch m.screen {
	case menuScreen:
		if key == "up" || key == "k" {
			m.menuIndex--
		}
		if key == "down" || key == "j" {
			m.menuIndex++
		}
		m.menuIndex = clamp(m.menuIndex, 0, 1)
		if key == "enter" {
			if m.menuIndex == 0 && len(m.plan.Targets) > 0 {
				m.screen = targetsScreen
			} else if m.menuIndex == 1 {
				m.openProfiles()
			}
		}
	case targetsScreen:
		if key == "up" || key == "k" {
			m.targetIndex--
		}
		if key == "down" || key == "j" {
			m.targetIndex++
		}
		m.targetIndex = clamp(m.targetIndex, 0, len(m.plan.Targets)-1)
		if key == "enter" {
			m.openTarget()
		}
	case modelsScreen:
		target, ok := m.target()
		if !ok || len(target.Tiers) == 0 {
			return noAction
		}
		tier := target.Tiers[m.tierIndex].ID
		// Typing has priority over navigation: a model name may hold q, j or k.
		if r, size := utf8.DecodeRuneInString(key); size == len(key) && r != utf8.RuneError && unicode.IsPrint(r) {
			m.values[target.ID][tier] += key
			return noAction
		}
		switch key {
		case "backspace":
			value := m.values[target.ID][tier]
			if _, size := utf8.DecodeLastRuneInString(value); size > 0 {
				m.values[target.ID][tier] = value[:len(value)-size]
			}
		case "ctrl+u":
			m.values[target.ID][tier] = ""
		case "up":
			m.tierIndex--
		case "down", "tab":
			m.tierIndex++
		case "enter":
			m.screen = reviewScreen
		}
		m.tierIndex = clamp(m.tierIndex, 0, len(target.Tiers)-1)
	case reviewScreen:
		// Digits toggle the optional packages, numbered as the plan lists them.
		if len(key) == 1 && key >= "1" && key <= "9" {
			if index := int(key[0] - '1'); index < len(m.plan.Packages) {
				id := m.plan.Packages[index].ID
				m.packages[id] = !m.packages[id]
			}
		}
		if key == "left" || key == "right" || key == "h" || key == "l" || key == "tab" {
			m.reviewBackFocused = !m.reviewBackFocused
		}
		if key == "enter" {
			if m.reviewBackFocused {
				m.back()
			} else if !m.installing {
				m.installing = true
				m.screen = installingScreen
				return installAction
			}
		}
	case profilesScreen:
		m.handleProfilesKey(key)
	case profileNameScreen:
		m.handleProfileNameKey(key)
	case profileEditScreen:
		m.handleProfileEditKey(key)
	}
	return noAction
}

func (m *Model) openProfiles() {
	m.profileStatus = ""
	m.profileError = ""
	m.profileIndex = 0
	for i, item := range m.plan.Profiles {
		if item.Name == m.activeProfileName() {
			m.profileIndex = i
			break
		}
	}
	m.screen = profilesScreen
}

func (m *Model) handleProfilesKey(key string) {
	if key == "up" || key == "k" {
		m.profileIndex--
		m.profileError = ""
	}
	if key == "down" || key == "j" {
		m.profileIndex++
		m.profileError = ""
	}
	m.profileIndex = clamp(m.profileIndex, 0, len(m.plan.Profiles)-1)
	selected := m.plan.Profiles[m.profileIndex]
	switch key {
	case "enter":
		if err := m.applyProfile(ProfileRequest{Action: "activate", Name: selected.Name}); err != nil {
			m.profileError = err.Error()
			return
		}
		m.profileError = ""
		m.profileStatus = "Perfil activo: " + selected.Name
	case "n":
		m.profileNameInput = ""
		m.profileError = ""
		m.screen = profileNameScreen
	case "e":
		if selected.Builtin || selected.Name == inferredProfile {
			m.profileError = "El perfil «inferido» es reservado y no se puede editar."
			return
		}
		m.startEditProfile(selected.Name, selected.Roles)
	case "d":
		if selected.Builtin || selected.Name == inferredProfile {
			m.profileError = "El perfil «inferido» es reservado y no se puede borrar."
			return
		}
		if err := m.applyProfile(ProfileRequest{Action: "delete", Name: selected.Name}); err != nil {
			m.profileError = err.Error()
			return
		}
		m.profileError = ""
		m.profileStatus = "Perfil borrado: " + selected.Name
		m.profileIndex = clamp(m.profileIndex, 0, len(m.plan.Profiles)-1)
	}
}

func (m *Model) handleProfileNameKey(key string) {
	if r, size := utf8.DecodeRuneInString(key); size == len(key) && r != utf8.RuneError && unicode.IsPrint(r) {
		m.profileNameInput += key
		m.profileError = ""
		return
	}
	switch key {
	case "backspace":
		if _, size := utf8.DecodeLastRuneInString(m.profileNameInput); size > 0 {
			m.profileNameInput = m.profileNameInput[:len(m.profileNameInput)-size]
		}
		m.profileError = ""
	case "ctrl+u":
		m.profileNameInput = ""
		m.profileError = ""
	case "enter":
		name := strings.TrimSpace(m.profileNameInput)
		if name == inferredProfile {
			m.profileError = "El nombre «inferido» es reservado."
			return
		}
		if len(name) == 0 || len(name) > 32 || !profileNamePattern.MatchString(name) {
			m.profileError = "Usa kebab-case en minúsculas (a-z, 0-9, -), de 1 a 32 caracteres."
			return
		}
		for _, item := range m.plan.Profiles {
			if item.Name == name {
				m.profileError = "Ya existe un perfil con ese nombre."
				return
			}
		}
		m.startEditProfile(name, nil)
	}
}

func (m *Model) startEditProfile(name string, roles map[string]RoleConfig) {
	m.profileEditingName = name
	m.profileFieldIndex = 0
	m.profileError = ""
	m.profileDraft = map[string]RoleConfig{}
	for _, role := range m.plan.ProfileRoles {
		m.profileDraft[role.ID] = roles[role.ID]
	}
	m.screen = profileEditScreen
}

func (m *Model) handleProfileEditKey(key string) {
	totalFields := len(m.plan.ProfileRoles) * 2
	if totalFields == 0 {
		return
	}
	role := m.plan.ProfileRoles[m.profileFieldIndex/2]
	isModelField := m.profileFieldIndex%2 == 0
	entry := m.profileDraft[role.ID]

	if isModelField {
		if r, size := utf8.DecodeRuneInString(key); size == len(key) && r != utf8.RuneError && unicode.IsPrint(r) {
			entry.Model += key
			m.profileDraft[role.ID] = entry
			m.profileError = ""
			return
		}
		switch key {
		case "backspace":
			if _, size := utf8.DecodeLastRuneInString(entry.Model); size > 0 {
				entry.Model = entry.Model[:len(entry.Model)-size]
				m.profileDraft[role.ID] = entry
			}
			return
		case "ctrl+u":
			entry.Model = ""
			m.profileDraft[role.ID] = entry
			return
		}
	} else {
		switch key {
		case "left", "h":
			entry.Effort = cycleEffort(m.plan.ProfileEfforts, entry.Effort, -1)
			m.profileDraft[role.ID] = entry
			return
		case "right", "l", " ":
			entry.Effort = cycleEffort(m.plan.ProfileEfforts, entry.Effort, 1)
			m.profileDraft[role.ID] = entry
			return
		case "backspace", "ctrl+u":
			entry.Effort = ""
			m.profileDraft[role.ID] = entry
			return
		}
	}

	switch key {
	case "up":
		m.profileFieldIndex--
	case "down", "tab":
		m.profileFieldIndex++
	case "enter":
		cleaned := map[string]RoleConfig{}
		for _, item := range m.plan.ProfileRoles {
			cfg := m.profileDraft[item.ID]
			cfg.Model = strings.TrimSpace(cfg.Model)
			if cfg.Model == inferredProfile {
				cfg.Model = ""
			}
			if cfg.Effort == inferredProfile {
				cfg.Effort = ""
			}
			cleaned[item.ID] = cfg
		}
		if err := m.applyProfile(ProfileRequest{Action: "save", Name: m.profileEditingName, Roles: cleaned, Activate: true}); err != nil {
			m.profileError = err.Error()
			return
		}
		m.profileError = ""
		m.profileStatus = "Perfil guardado y activado: " + m.profileEditingName
		for i, item := range m.plan.Profiles {
			if item.Name == m.profileEditingName {
				m.profileIndex = i
				break
			}
		}
		m.screen = profilesScreen
		return
	}
	m.profileFieldIndex = clamp(m.profileFieldIndex, 0, totalFields-1)
}

func cycleEffort(options []string, current string, delta int) string {
	if len(options) == 0 {
		return ""
	}
	effective := current
	if effective == "" {
		effective = inferredProfile
	}
	idx := 0
	for i, item := range options {
		if item == effective {
			idx = i
			break
		}
	}
	next := options[(idx+delta+len(options))%len(options)]
	if next == inferredProfile {
		return ""
	}
	return next
}

func (m *Model) applyProfile(req ProfileRequest) error {
	if m.onProfile != nil {
		updated, err := m.onProfile(req)
		if err != nil {
			return err
		}
		m.plan = updated
		m.syncPlanValues()
		return nil
	}
	// Pure in-memory update when no persistence handler is attached (unit tests).
	switch req.Action {
	case "activate":
		m.plan.ActiveProfile = req.Name
	case "save":
		updated := false
		for i := range m.plan.Profiles {
			if m.plan.Profiles[i].Name == req.Name {
				m.plan.Profiles[i].Roles = req.Roles
				updated = true
				break
			}
		}
		if !updated {
			m.plan.Profiles = append(m.plan.Profiles, Profile{Name: req.Name, Builtin: false, Roles: req.Roles})
			sort.SliceStable(m.plan.Profiles[1:], func(i, j int) bool {
				return m.plan.Profiles[i+1].Name < m.plan.Profiles[j+1].Name
			})
		}
		if req.Activate {
			m.plan.ActiveProfile = req.Name
		}
	case "delete":
		kept := make([]Profile, 0, len(m.plan.Profiles))
		for _, item := range m.plan.Profiles {
			if item.Name != req.Name {
				kept = append(kept, item)
			}
		}
		m.plan.Profiles = kept
		if m.plan.ActiveProfile == req.Name {
			m.plan.ActiveProfile = inferredProfile
		}
	}
	return nil
}

func (m *Model) openTarget() {
	target, ok := m.target()
	if !ok {
		return
	}
	m.tierIndex = 0
	if target.Inherited || len(target.Tiers) == 0 {
		m.screen = reviewScreen
	} else {
		m.screen = modelsScreen
	}
}
func (m *Model) back() {
	switch m.screen {
	case targetsScreen, profilesScreen:
		m.screen = menuScreen
	case profileNameScreen, profileEditScreen:
		m.profileError = ""
		m.screen = profilesScreen
	case modelsScreen:
		m.screen = targetsScreen
	case reviewScreen:
		target, _ := m.target()
		if target.Inherited || len(target.Tiers) == 0 {
			m.screen = targetsScreen
		} else {
			m.screen = modelsScreen
		}
	}
}
func (m Model) target() (Target, bool) {
	if m.targetIndex < 0 || m.targetIndex >= len(m.plan.Targets) {
		return Target{}, false
	}
	return m.plan.Targets[m.targetIndex], true
}

// Models returns the trimmed model of each tier of the current target; an
// empty one clears that tier.
func (m Model) Models() map[string]string {
	target, ok := m.target()
	if !ok || target.Inherited || len(target.Tiers) == 0 {
		return nil
	}
	out := map[string]string{}
	for _, tier := range target.Tiers {
		out[tier.ID] = strings.TrimSpace(m.values[target.ID][tier.ID])
	}
	return out
}

func (m *Model) keepFocusVisible()     {}
func (m Model) InstallRequested() bool { return m.installing }
func (m Model) TargetID() string {
	target, ok := m.target()
	if !ok {
		return ""
	}
	return target.ID
}
func (m Model) InstallRequest() (InstallRequest, bool) {
	if !m.installing || m.TargetID() == "" {
		return InstallRequest{}, false
	}
	return InstallRequest{Target: m.TargetID(), Models: m.Models(), Packages: m.selectedPackages(), Profile: m.plan.ActiveProfile}, true
}

// selectedPackages lists the chosen packages in plan order; none leaves the
// installer default, which keeps a previous SDD install.
func (m Model) selectedPackages() []string {
	var out []string
	for _, item := range m.plan.Packages {
		if m.packages[item.ID] {
			out = append(out, item.ID)
		}
	}
	return out
}
func clamp(value, low, high int) int {
	if high < low || value < low {
		return low
	}
	if value > high {
		return high
	}
	return value
}
