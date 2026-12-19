package installer

import (
	"fmt"
	"strings"

	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
)

var (
	titleStyle = lipgloss.NewStyle().Bold(true)
	focusStyle = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.AdaptiveColor{Light: "#007C83", Dark: "#69D5D0"})
	mutedStyle = lipgloss.NewStyle().Foreground(lipgloss.AdaptiveColor{Light: "#626975", Dark: "#9CA6B5"})
	stepStyle  = lipgloss.NewStyle().Foreground(lipgloss.AdaptiveColor{Light: "#946000", Dark: "#E8B86D"})
)

const (
	modelHelp       = "↑/↓ tier · Escribir modelo · Retroceso borrar · Ctrl+U vaciar · Enter revisar · Esc atrás · Ctrl+C salir"
	profilesHelp    = "↑/↓ mover · Enter activar · n nuevo · e editar · d borrar · Esc atrás · q salir"
	profileNameHelp = "Escribir nombre (kebab-case) · Retroceso borrar · Enter editar roles · Esc atrás · Ctrl+C salir"
	profileEditHelp = "↑/↓ campo · Escribir modelo · ←/→ effort · Ctrl+U inferido · Enter guardar · Esc cancelar · Ctrl+C salir"
)

func wrappedHelpLines(hint string, width int) []string {
	lines := []string{}
	current := ""
	for _, shortcut := range strings.Split(hint, " · ") {
		if current != "" && lipgloss.Width(current+" · "+shortcut) > width {
			lines = append(lines, current)
			current = ""
		}
		if current != "" {
			current += " · "
		}
		current += shortcut
	}
	return append(lines, current)
}

func (m Model) View() string {
	switch m.screen {
	case targetsScreen:
		return m.targetsView()
	case modelsScreen:
		return m.modelsView()
	case reviewScreen:
		return m.reviewView()
	case installingScreen:
		return m.frame("Instalando…", "Tu configuración está en camino.", []string{focusStyle.Render("◌ Instalación en curso")}, "", 3)
	case profilesScreen:
		return m.profilesView()
	case profileNameScreen:
		return m.profileNameView()
	case profileEditScreen:
		return m.profileEditView()
	default:
		body := []string{}
		hint := "↑/↓ mover · Enter continuar · q salir"
		if len(m.plan.Targets) == 0 {
			body = append(body, "No hay destinos disponibles.")
			body = append(body, m.option("Perfiles de agentes", "Activo: "+m.activeProfileName(), m.menuIndex == 1))
			hint = "↑/↓ mover · Enter continuar · q salir"
		} else {
			body = append(body, m.option("Configurar un destino", "", m.menuIndex == 0))
			body = append(body, m.option("Perfiles de agentes", "Activo: "+m.activeProfileName(), m.menuIndex == 1))
		}
		return m.frame("Tu flujo, a tu manera.", "Configura el entorno de tus agentes.", body, hint, 0)
	}
}

// frame keeps the same quiet visual rhythm across the entire setup flow.
// ANSI-aware truncation preserves both terminal cell widths and color resets.
func (m Model) frame(title, subtitle string, body []string, hint string, step int) string {
	width := m.width
	if width <= 0 {
		width = 80
	}
	width = min(width, 88)
	inset := 2
	if width < 40 {
		inset = 1
	}
	available := max(1, width-2*inset)
	brand := focusStyle.Render("╰┬╯ ospec") + mutedStyle.Render(" / setup")
	progress := []string{"Inicio", "01 Destino", "02 Configuración", "03 Instalación", "Perfiles"}[step]
	if width < 40 {
		brand = focusStyle.Render("╰┬╯ ospec")
		progress = []string{"Inicio", "01 Destino", "02 Config.", "03 Instalar", "Perfiles"}[step]
	}
	lines := []string{brand + "  " + stepStyle.Render(progress), mutedStyle.Render(strings.Repeat("─", available)), titleStyle.Render(title)}
	if subtitle != "" {
		lines = append(lines, mutedStyle.Render(subtitle))
	}
	lines = append(lines, "")
	lines = append(lines, body...)
	if hint != "" {
		lines = append(lines, "", mutedStyle.Render(strings.Repeat("─", available)))
		// Wrap at complete shortcut boundaries so a narrow terminal keeps all keys.
		for _, line := range wrappedHelpLines(hint, available) {
			lines = append(lines, help(line))
		}
	}
	for i, line := range lines {
		lines[i] = strings.Repeat(" ", inset) + ansi.Truncate(line, available, "…")
	}
	return strings.Join(lines, "\n") + "\n"
}

func (m Model) option(label, detail string, selected bool) string {
	prefix := "  "
	if selected {
		prefix = "› "
	}
	text := prefix + label
	if selected {
		text = focusStyle.Render(text)
	}
	if detail != "" {
		text += "  " + mutedStyle.Render(detail)
	}
	return text
}

func (m Model) availableWidth() int {
	width := m.width
	if width <= 0 {
		width = 80
	}
	width = min(width, 88)
	if width < 40 {
		return max(1, width-2)
	}
	return max(1, width-4)
}

// Derive the visible window from focus rather than maintaining a second cursor.
func (m Model) window(total, focus int) (int, int) {
	rows := max(1, m.height-12)
	avail := m.availableWidth()
	switch m.screen {
	case modelsScreen:
		// Reserve the wrapped help, the file note and an optional warning.
		rows = max(1, (m.height-10-len(wrappedHelpLines(modelHelp, avail)))/2)
	case profilesScreen:
		rows = max(1, m.height-11-len(wrappedHelpLines(profilesHelp, avail)))
	case profileEditScreen:
		rows = max(1, m.height-10-len(wrappedHelpLines(profileEditHelp, avail)))
	}
	if m.height <= 0 {
		rows = 12
	}
	start := max(0, focus-rows+1)
	return start, min(total, start+rows)
}
func windowNote(start, end, total int) string {
	return mutedStyle.Render(fmt.Sprintf("  %d–%d de %d", start+1, end, total))
}

func (m Model) targetsView() string {
	lines := []string{}
	start, end := m.window(len(m.plan.Targets), m.targetIndex)
	for i := start; i < end; i++ {
		t := m.plan.Targets[i]
		lines = append(lines, m.option(t.Label, t.InstallDescription, i == m.targetIndex))
	}
	if end-start < len(m.plan.Targets) {
		lines = append(lines, windowNote(start, end, len(m.plan.Targets)))
	}
	return m.frame("Elige un destino", "Donde empieza tu flujo de trabajo.", lines, "↑/↓ mover · Enter continuar · Esc atrás · q salir", 1)
}
func (m Model) modelsView() string {
	target, ok := m.target()
	if !ok {
		return m.targetsView()
	}
	lines := []string{}
	start, end := m.window(len(target.Tiers), m.tierIndex)
	for i := start; i < end; i++ {
		tier := target.Tiers[i]
		value := m.values[target.ID][tier.ID]
		if i == m.tierIndex {
			value += "▏"
		}
		if strings.TrimSpace(value) == "" || value == "▏" {
			value += mutedStyle.Render(emptyLabel(tier))
		}
		lines = append(lines, m.option(fmt.Sprintf("%-8s", tier.ID), value, i == m.tierIndex))
		lines = append(lines, "    "+mutedStyle.Render(agentsNote(tier)))
	}
	if end-start < len(target.Tiers) {
		lines = append(lines, windowNote(start, end, len(target.Tiers)))
	}
	if m.plan.Warning != "" {
		lines = append(lines, "", stepStyle.Render("aviso: "+m.plan.Warning))
	}
	if m.plan.ModelsFile != "" {
		lines = append(lines, "", mutedStyle.Render("Se guarda en "+m.plan.ModelsFile))
	}
	return m.frame("Modelos para "+target.Label, "Escribe el modelo de cada tier, tal como lo nombra "+target.Label+".", lines, modelHelp, 2)
}
func (m Model) reviewView() string {
	target, ok := m.target()
	if !ok {
		return m.targetsView()
	}
	lines := []string{}
	if target.Inherited || len(target.Tiers) == 0 {
		lines = append(lines, mutedStyle.Render("Heredado del host"))
	}
	width := max(1, min(m.width, 88)-6)
	if m.width < 40 {
		width = max(1, m.width-4)
	}
	models := m.Models()
	for _, tier := range target.Tiers {
		value := models[tier.ID]
		if value == "" {
			value = strings.TrimSpace(emptyLabel(tier))
		}
		for _, line := range strings.Split(ansi.Wrap(fmt.Sprintf("%-8s %s · %s", tier.ID, value, agentsNote(tier)), width, ""), "\n") {
			lines = append(lines, "  "+line)
		}
	}
	if m.plan.ActiveProfile != "" {
		profileDesc := m.activeProfileName()
		if profileDesc == inferredProfile {
			profileDesc += " (la sesión elige)"
		}
		lines = append(lines, "  "+fmt.Sprintf("%-8s %s", "perfil", profileDesc))
	}
	hint := "←/→ elegir · Enter confirmar · Esc atrás · q salir"
	if len(m.plan.Packages) > 0 {
		lines = append(lines, "", mutedStyle.Render("Paquetes opcionales"))
		for i, item := range m.plan.Packages {
			mark := "[ ]"
			if m.packages[item.ID] {
				mark = "[x]"
			}
			lines = append(lines, fmt.Sprintf("  %s %d %s", mark, i+1, item.Label))
			if item.Description != "" {
				lines = append(lines, "      "+mutedStyle.Render(item.Description))
			}
		}
		hint = fmt.Sprintf("1-%d paquetes · ", len(m.plan.Packages)) + hint
	}
	lines = append(lines, "", m.option("Volver", "", m.reviewBackFocused)+"    "+m.option("Instalar", "", !m.reviewBackFocused))
	return m.frame("Revisar instalación", target.Label, lines, hint, 3)
}

func (m Model) profilesView() string {
	lines := []string{}
	active := m.activeProfileName()
	start, end := m.window(len(m.plan.Profiles), m.profileIndex)
	for i := start; i < end; i++ {
		item := m.plan.Profiles[i]
		label := item.Name
		if item.Name == active {
			label += " [activo]"
		}
		detail := profileSummaryText(item, m.plan.ProfileRoles)
		lines = append(lines, m.option(label, detail, i == m.profileIndex))
	}
	if end-start < len(m.plan.Profiles) {
		lines = append(lines, windowNote(start, end, len(m.plan.Profiles)))
	}
	if m.profileError != "" {
		lines = append(lines, "", stepStyle.Render("error: "+m.profileError))
	} else if m.profileStatus != "" {
		lines = append(lines, "", focusStyle.Render(m.profileStatus))
	}
	if m.plan.ProfilesWarning != "" {
		lines = append(lines, "", stepStyle.Render("aviso: "+m.plan.ProfilesWarning))
	}
	if m.plan.ProfilesFile != "" {
		lines = append(lines, "", mutedStyle.Render("Se guarda en "+m.plan.ProfilesFile))
	}
	return m.frame("Perfiles de agentes", "Por defecto «inferido»: la sesión elige dentro del tier mínimo y tope xhigh.", lines, profilesHelp, 4)
}

func (m Model) profileNameView() string {
	lines := []string{
		m.option("Nombre", m.profileNameInput+"▏", true),
		"    " + mutedStyle.Render("minúsculas, números y guiones (1–32); «inferido» es reservado"),
	}
	if m.profileError != "" {
		lines = append(lines, "", stepStyle.Render("error: "+m.profileError))
	}
	return m.frame("Nuevo perfil", "Elige un identificador corto en kebab-case.", lines, profileNameHelp, 4)
}

func (m Model) profileEditView() string {
	type fieldRow struct {
		label  string
		value  string
		active bool
	}
	rows := []fieldRow{}
	for idx, role := range m.plan.ProfileRoles {
		cfg := m.profileDraft[role.ID]
		modelIdx := idx * 2
		effortIdx := modelIdx + 1

		modelVal := cfg.Model
		if modelIdx == m.profileFieldIndex {
			modelVal += "▏"
		}
		if strings.TrimSpace(cfg.Model) == "" {
			modelVal += mutedStyle.Render(" " + inferredProfile)
		}
		rows = append(rows, fieldRow{
			label:  fmt.Sprintf("%-10s modelo", role.ID),
			value:  modelVal,
			active: modelIdx == m.profileFieldIndex,
		})

		effortVal := cfg.Effort
		if effortVal == "" {
			effortVal = inferredProfile
		}
		rows = append(rows, fieldRow{
			label:  fmt.Sprintf("%-10s effort", role.ID),
			value:  "< " + effortVal + " >",
			active: effortIdx == m.profileFieldIndex,
		})
	}

	lines := []string{}
	start, end := m.window(len(rows), m.profileFieldIndex)
	for i := start; i < end; i++ {
		lines = append(lines, m.option(rows[i].label, rows[i].value, rows[i].active))
	}
	if end-start < len(rows) {
		lines = append(lines, windowNote(start, end, len(rows)))
	}
	if m.profileError != "" {
		lines = append(lines, "", stepStyle.Render("error: "+m.profileError))
	}
	return m.frame("Perfil: "+m.profileEditingName, "Fija modelo y effort como suelo (nunca max) o deja «inferido».", lines, profileEditHelp, 4)
}

func profileSummaryText(item Profile, roles []ProfileRole) string {
	if item.Builtin || item.Name == inferredProfile {
		return "por defecto · la sesión elige"
	}
	parts := []string{}
	for _, role := range roles {
		cfg := item.Roles[role.ID]
		if cfg.Model == "" && cfg.Effort == "" {
			continue
		}
		m := cfg.Model
		if m == "" {
			m = inferredProfile
		}
		e := cfg.Effort
		if e == "" {
			e = inferredProfile
		}
		parts = append(parts, fmt.Sprintf("%s:%s/%s", role.ID, m, e))
	}
	if len(parts) == 0 {
		return "todo inferido"
	}
	return strings.Join(parts, " · ")
}

// emptyLabel says what an unassigned tier does: Claude's alias, or inherit.
func emptyLabel(tier Tier) string {
	if tier.Fallback != "" {
		return " " + tier.Fallback + " (alias por defecto)"
	}
	return " hereda el modelo de la sesión"
}
func agentsNote(tier Tier) string {
	if len(tier.Agents) == 1 {
		return "1 agente"
	}
	return fmt.Sprintf("%d agentes", len(tier.Agents))
}
func help(text string) string  { return mutedStyle.Render(text) }
func (m Model) String() string { return fmt.Sprintf("installer screen %d", m.screen) }
