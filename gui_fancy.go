//go:build !cli

/*
 * SPDX-License-Identifier: GPL-3.0
 * RustCord Installer, a cross platform gui/cli app for installing RustCord
 * Copyright (c) 2023 Vendicated and Vencord contributors
 */

package main

// Custom-drawn pieces of the RustCord installer: the glowing backdrop, the hero banner,
// the Discord install cards and the big gradient action button.

import (
	"image/color"
	"strconv"

	"github.com/AllenDang/cimgui-go/imgui"
	g "github.com/AllenDang/giu"
)

var themeWhite = color.RGBA{0xff, 0xff, 0xff, 0xff}

// u32 packs a straight-alpha colour the way Dear ImGui expects (0xAABBGGRR).
func u32(c color.RGBA) uint32 {
	return uint32(c.R) | uint32(c.G)<<8 | uint32(c.B)<<16 | uint32(c.A)<<24
}

func vec(x, y float32) imgui.Vec2 {
	return imgui.Vec2{X: x, Y: y}
}

// gradientRoundRect fills a horizontally graded rectangle with rounded corners.
// ImGui can't round a multi-colour rectangle, so the rounded ends are drawn in solid colours.
func gradientRoundRect(dl *imgui.DrawList, min, max imgui.Vec2, rounding float32, left, right color.RGBA) {
	w := max.X - min.X
	h := max.Y - min.Y
	if rounding > h/2 {
		rounding = h / 2
	}
	if rounding*2 > w {
		rounding = w / 2
	}
	if rounding <= 0 {
		dl.AddRectFilledMultiColor(min, max, u32(left), u32(right), u32(right), u32(left))
		return
	}
	dl.AddRectFilledV(min, vec(min.X+rounding, max.Y), u32(left), rounding, imgui.DrawFlagsRoundCornersLeft)
	dl.AddRectFilledMultiColor(vec(min.X+rounding, min.Y), vec(max.X-rounding, max.Y), u32(left), u32(right), u32(right), u32(left))
	dl.AddRectFilledV(vec(max.X-rounding, min.Y), max, u32(right), rounding, imgui.DrawFlagsRoundCornersRight)
}

// drawSparkle draws a four-pointed twinkle like the ones around the RustCord mascot.
func drawSparkle(dl *imgui.DrawList, cx, cy, size float32, col color.RGBA) {
	thin := size * 0.26
	c := u32(col)
	dl.PathClear()
	dl.PathLineTo(vec(cx, cy-size))
	dl.PathLineTo(vec(cx+thin, cy))
	dl.PathLineTo(vec(cx, cy+size))
	dl.PathLineTo(vec(cx-thin, cy))
	dl.PathFillConvex(c)
	dl.PathClear()
	dl.PathLineTo(vec(cx-size, cy))
	dl.PathLineTo(vec(cx, cy-thin))
	dl.PathLineTo(vec(cx+size, cy))
	dl.PathLineTo(vec(cx, cy+thin))
	dl.PathFillConvex(c)
}

type sparkleSpot struct {
	x, y, size float32
	alpha      uint8
	blue       bool
}

var backdropSparkles = []sparkleSpot{
	{0.06, 0.30, 7, 0x70, false},
	{0.95, 0.42, 9, 0x60, true},
	{0.88, 0.86, 6, 0x50, false},
	{0.03, 0.72, 5, 0x50, true},
	{0.52, 0.97, 6, 0x40, false},
	{0.70, 0.04, 5, 0x50, true},
}

// drawBackdrop paints the window: a deep night gradient with two soft glows and a few sparkles.
func drawBackdrop() {
	dl := imgui.WindowDrawList()
	p := imgui.WindowPos()
	size := imgui.WindowSize()
	end := vec(p.X+size.X, p.Y+size.Y)

	dl.AddRectFilledMultiColor(p, end, u32(ThemeBg1), u32(ThemeBg0), u32(ThemeBgDim), u32(ThemeBg0))

	glow := func(cx, cy, radius float32, c color.RGBA) {
		for i := 0; i < 7; i++ {
			t := float32(i) / 7
			dl.AddCircleFilledV(vec(cx, cy), radius*(1-t*0.8), u32(withAlpha(c, uint8(6+i*3))), 64)
		}
	}
	glow(p.X+size.X*0.95, p.Y+size.Y*0.02, scaled(320), ThemeAccentPurple)
	glow(p.X+size.X*0.02, p.Y+size.Y*1.02, scaled(360), ThemeAccentBlue)

	for _, s := range backdropSparkles {
		col := Ternary(s.blue, ThemeAccentBlue, ThemeAccentPurple)
		drawSparkle(dl, p.X+size.X*s.x, p.Y+size.Y*s.y, scaled(s.size), withAlpha(col, s.alpha))
	}
}

// renderHero draws the banner at the top: the mascot, the name, a tagline and build info.
func renderHero() g.Widget {
	return g.Custom(func() {
		availW, _ := g.GetAvailableRegion()
		height := scaled(156)
		start := imgui.CursorScreenPos()
		end := vec(start.X+availW, start.Y+height)
		dl := imgui.WindowDrawList()
		rounding := scaled(28)

		gradientRoundRect(dl, start, end, rounding, withAlpha(ThemeAccentPurple, 0x4a), withAlpha(ThemeAccentBlue, 0x30))
		dl.AddRectV(start, end, u32(withAlpha(ThemeFg1, 0x2c)), rounding, imgui.DrawFlagsRoundCornersAll, scaled(1.5))

		// A little cluster of sparkles on the right of the banner
		drawSparkle(dl, end.X-scaled(70), start.Y+scaled(42), scaled(13), withAlpha(ThemeFg1, 0xd0))
		drawSparkle(dl, end.X-scaled(42), start.Y+scaled(78), scaled(7), withAlpha(ThemeAccentBlue, 0xc0))
		drawSparkle(dl, end.X-scaled(104), start.Y+scaled(96), scaled(6), withAlpha(ThemeAccentPurple, 0xd0))

		pad := scaled(26)
		iconSize := scaled(108)
		textX := start.X + pad
		if appIcon != nil {
			iconPos := vec(start.X+pad, start.Y+(height-iconSize)/2)
			// soft glow behind the mascot
			dl.AddCircleFilledV(vec(iconPos.X+iconSize/2, iconPos.Y+iconSize/2), iconSize*0.62, u32(withAlpha(ThemeAccentPurple, 0x30)), 64)
			imgui.SetCursorScreenPos(iconPos)
			g.ImageWithRgba(appIcon).Size(iconSize, iconSize).Build()
			textX = iconPos.X + iconSize + scaled(24)
		}

		nextLine := func(offset float32) {
			pos := imgui.CursorScreenPos()
			imgui.SetCursorScreenPos(vec(textX, pos.Y+offset))
		}

		imgui.SetCursorScreenPos(vec(textX, start.Y+scaled(24)))
		fontSemiBold(46).style().
			SetColor(g.StyleColorText, ThemeFg1).
			To(g.Label("RustCord")).Build()
		nextLine(-scaled(6))
		fontRegular(20).style().
			SetColor(g.StyleColorText, ThemeAccentBlue).
			To(g.Label("Your little corner of Discord")).Build()
		nextLine(scaled(4))
		renderHeaderMetadata().Build()

		imgui.SetCursorScreenPos(vec(start.X, end.Y))
		imgui.Dummy(vec(0, 0))
	})
}

// drawPill draws a small rounded status badge and returns its width.
func drawPill(x, y float32, text string, col color.RGBA) float32 {
	var width float32
	fontSemiBold(14).style().
		SetColor(g.StyleColorText, col).
		To(g.Custom(func() {
			textW, textH := g.CalcTextSize(text)
			padX, padY := scaled(10), scaled(4)
			width = textW + padX*2
			min := vec(x, y)
			max := vec(x+width, y+textH+padY*2)
			radius := (max.Y - min.Y) / 2
			dl := imgui.WindowDrawList()
			dl.AddRectFilledV(min, max, u32(withAlpha(col, 0x24)), radius, imgui.DrawFlagsRoundCornersAll)
			dl.AddRectV(min, max, u32(withAlpha(col, 0x80)), radius, imgui.DrawFlagsRoundCornersAll, scaled(1))
			imgui.SetCursorScreenPos(vec(x+padX, y+padY))
			g.Label(text).Build()
		})).Build()
	return width
}

type installPill struct {
	text string
	col  color.RGBA
}

func installPills(d *DiscordInstall) []installPill {
	var pills []installPill
	if d.phoenixVersion != "" {
		switch {
		case d.phoenixInstalled():
			pills = append(pills, installPill{"New app: RustCord", ThemeAccentGreen})
		case d.canUsePhoenix():
			pills = append(pills, installPill{"New app: not set up", ThemeAccentYellow})
		default:
			pills = append(pills, installPill{"New app: not supported yet", ThemeGrey1})
		}
		if !d.hasElectron() {
			return pills
		}
		mod := d.InstalledMod()
		old := installPill{"Old app: " + Ternary(mod == "", "not modded", mod), Ternary(mod == ModRustCord, ThemeAccentGreen, ThemeGrey1)}
		// The app that opens comes first
		return Ternary(d.phoenixDefault, append(pills, old), append([]installPill{old}, pills...))
	}
	switch d.InstalledMod() {
	case ModRustCord:
		pills = append(pills, installPill{"RustCord installed", ThemeAccentGreen})
	case ModVencord:
		pills = append(pills, installPill{"Vencord is installed", ThemeAccentYellow})
	case ModEquicord:
		pills = append(pills, installPill{"Equicord is installed", ThemeAccentOrange})
	case ModOther:
		pills = append(pills, installPill{"Another mod is installed", ThemeAccentOrange})
	default:
		pills = append(pills, installPill{"Not modded", ThemeGrey1})
	}
	if d.isOpenAsar != nil && *d.isOpenAsar {
		pills = append(pills, installPill{"OpenAsar", ThemeAccentAqua})
	}
	if d.isFlatpak {
		pills = append(pills, installPill{"Flatpak", ThemeAccentBlue})
	}
	return pills
}

// fitText shortens text from the middle until it fits within maxW in the current font.
func fitText(text string, maxW float32) string {
	if w, _ := g.CalcTextSize(text); w <= maxW {
		return text
	}
	runes := []rune(text)
	for keep := len(runes) - 1; keep > 6; keep-- {
		head := keep / 2
		tail := keep - head
		candidate := string(runes[:head]) + "…" + string(runes[len(runes)-tail:])
		if w, _ := g.CalcTextSize(candidate); w <= maxW {
			return candidate
		}
	}
	return string(runes[:6]) + "…"
}

// renderInstallCard draws one Discord install as a clickable card.
func renderInstallCard(i int, d *DiscordInstall, pos imgui.Vec2, w, h float32) {
	imgui.SetCursorScreenPos(pos)
	clicked := imgui.InvisibleButton("##install_card_"+strconv.Itoa(i), vec(w, h))
	hovered := imgui.IsItemHovered()
	if hovered {
		imgui.SetMouseCursor(imgui.MouseCursorHand)
	}
	if clicked {
		makeRadioOnChange(i)()
	}

	selected := radioIdx == i
	dl := imgui.WindowDrawList()
	end := vec(pos.X+w, pos.Y+h)
	rounding := scaled(20)

	if selected {
		grow := scaled(3)
		dl.AddRectV(vec(pos.X-grow, pos.Y-grow), vec(end.X+grow, end.Y+grow), u32(withAlpha(ThemeAccentPurple, 0x40)), rounding+grow, imgui.DrawFlagsRoundCornersAll, scaled(4))
		gradientRoundRect(dl, pos, end, rounding, blendColor(ThemeAccentPurple, ThemeBg0, 0.30), blendColor(ThemeAccentBlue, ThemeBg0, 0.18))
		dl.AddRectV(pos, end, u32(ThemeAccentPurple), rounding, imgui.DrawFlagsRoundCornersAll, scaled(2))
	} else {
		bg := Ternary(hovered, ThemeBgCurrentWord, ThemeBg0)
		dl.AddRectFilledV(pos, end, u32(withAlpha(bg, 0xe6)), rounding, imgui.DrawFlagsRoundCornersAll)
		dl.AddRectV(pos, end, u32(Ternary(hovered, ThemeFg0Muted, ThemeFg0Muted2)), rounding, imgui.DrawFlagsRoundCornersAll, scaled(1.5))
	}

	// radio dot
	cx := pos.X + scaled(28)
	cy := pos.Y + h/2
	dl.AddCircleV(vec(cx, cy), scaled(10), u32(Ternary(selected, ThemeAccentPurple, ThemeGrey0)), 32, scaled(2))
	if selected {
		dl.AddCircleFilledV(vec(cx, cy), scaled(5.5), u32(ThemeAccentPurple), 32)
	}

	textX := pos.X + scaled(54)
	maxTextW := end.X - textX - scaled(18)

	var titleW, titleH float32
	imgui.SetCursorScreenPos(vec(textX, pos.Y+scaled(16)))
	fontSemiBold(22).style().
		SetColor(g.StyleColorText, ThemeFg1).
		To(g.Custom(func() {
			g.Label(branchDisplayName(d.branch)).Build()
			size := imgui.ItemRectSize()
			titleW, titleH = size.X, size.Y
		})).Build()

	pillX := textX + titleW + scaled(12)
	pillY := pos.Y + scaled(16) + titleH/2 - scaled(11)
	for _, pill := range installPills(d) {
		if pillX > end.X-scaled(60) {
			break
		}
		pillX += drawPill(pillX, pillY, pill.text, pill.col) + scaled(8)
	}

	fontRegular(16).style().
		SetColor(g.StyleColorText, ThemeGrey2).
		To(g.Custom(func() {
			_, lineH := g.CalcTextSize("Ag")
			imgui.SetCursorScreenPos(vec(textX, end.Y-scaled(16)-lineH))
			g.Label(fitText(d.path, maxTextW)).Build()
		})).Build()
}

// renderInstallCards lays the installs out as cards, two per row when there's room.
func renderInstallCards() g.Widget {
	return g.Custom(func() {
		if len(discords) == 0 {
			return
		}
		availW, _ := g.GetAvailableRegion()
		cols := 1
		if availW > scaled(760) && len(discords) > 1 {
			cols = 2
		}
		gap := scaled(14)
		cardW := (availW - gap*float32(cols-1)) / float32(cols)
		cardH := scaled(100)
		origin := imgui.CursorScreenPos()

		for i, v := range discords {
			col := i % cols
			row := i / cols
			pos := vec(snap(origin.X+float32(col)*(cardW+gap)), snap(origin.Y+float32(row)*(cardH+gap)))
			renderInstallCard(i, v.(*DiscordInstall), pos, snap(cardW), cardH)
		}

		rows := (len(discords) + cols - 1) / cols
		imgui.SetCursorScreenPos(vec(origin.X, origin.Y+float32(rows)*(cardH+gap)-gap))
		imgui.Dummy(vec(0, 0))
	})
}

// primaryActionLabel picks the wording for the big button based on what the selected install has.
func primaryActionLabel(d *DiscordInstall) (label, tip string) {
	if d == nil {
		return "Install RustCord", "Patch the selected Discord install with RustCord"
	}
	switch {
	case d.canUsePhoenix() && !d.phoenixInstalled() && (!d.hasElectron() || d.InstalledMod() == ModRustCord):
		return "Add RustCord to the new Discord", "This Discord has the new app, and RustCord isn't set up for it yet"
	case d.phoenixOutdated():
		return "Update RustCord", "Download the newest RustCord and reinstall it"
	case !d.hasElectron() && d.phoenixInstalled():
		return "Reinstall RustCord", "RustCord is already installed here. Reinstall it anyway"
	}
	switch d.InstalledMod() {
	case ModRustCord:
		if InstalledHash != "" && InstalledHash != "None" && LatestHash != "" && InstalledHash != LatestHash {
			return "Update RustCord", "Download the newest RustCord build and reinstall it"
		}
		return "Reinstall RustCord", "RustCord is already installed here. Reinstall it anyway"
	case ModVencord:
		return "Swap for RustCord", "Replace Vencord with RustCord. Your Vencord plugins and settings come with you"
	case ModEquicord, ModOther:
		return "Swap for RustCord", "Replace the mod that's installed here with RustCord"
	}
	return "Install RustCord", "Patch the selected Discord install with RustCord"
}

// gradientButton draws the big pill-shaped call-to-action.
func gradientButton(id, label string, height float32, disabled bool, tip string, onClick func()) g.Widget {
	return g.Custom(func() {
		availW, _ := g.GetAvailableRegion()
		pos := imgui.CursorScreenPos()
		end := vec(pos.X+availW, pos.Y+height)

		clicked := imgui.InvisibleButton(id, vec(availW, height))
		hovered := imgui.IsItemHovered()
		active := imgui.IsItemActive()
		if hovered {
			if !disabled {
				imgui.SetMouseCursor(imgui.MouseCursorHand)
			}
			if tip != "" {
				Tooltip(tip).Build()
			}
		}

		dl := imgui.WindowDrawList()
		left, right := ThemeAccentPurple, ThemeAccentBlue
		textCol := ThemeBgDim
		switch {
		case disabled:
			left, right = ThemeBg3, ThemeBg3
			textCol = ThemeGrey1
		case active:
			left, right = accentActive(left), accentActive(right)
		case hovered:
			left, right = blendColor(left, themeWhite, 0.85), blendColor(right, themeWhite, 0.85)
		}

		if !disabled {
			// soft glow under the button
			shadow := scaled(Ternary[float32](hovered, 8, 5))
			dl.AddRectFilledV(vec(pos.X+scaled(10), pos.Y+shadow), vec(end.X-scaled(10), end.Y+shadow), u32(withAlpha(ThemeAccentPurple, 0x38)), height/2, imgui.DrawFlagsRoundCornersAll)
		}
		gradientRoundRect(dl, pos, end, height/2, left, right)
		if !disabled {
			// glossy top highlight
			dl.AddRectFilledV(vec(pos.X+height/3, pos.Y+scaled(4)), vec(end.X-height/3, pos.Y+height*0.42), u32(withAlpha(themeWhite, 0x22)), height/4, imgui.DrawFlagsRoundCornersAll)
			drawSparkle(dl, pos.X+scaled(30), pos.Y+height/2, scaled(9), withAlpha(themeWhite, 0xc0))
			drawSparkle(dl, end.X-scaled(30), pos.Y+height/2, scaled(9), withAlpha(themeWhite, 0xc0))
		}

		fontSemiBold(24).style().
			SetColor(g.StyleColorText, textCol).
			To(g.Custom(func() {
				textW, textH := g.CalcTextSize(label)
				imgui.SetCursorScreenPos(vec(snap(pos.X+(availW-textW)/2), snap(pos.Y+(height-textH)/2)))
				g.Label(label).Build()
			})).Build()

		imgui.SetCursorScreenPos(vec(pos.X, end.Y))
		imgui.Dummy(vec(0, 0))

		if clicked && !disabled {
			onClick()
		}
	})
}
