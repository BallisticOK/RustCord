package main

import (
	"os"
	"path"
	"strings"
)

var macDiscordScanDenied bool

func isResourcesFolderValid(dir string) bool {
	return ExistsFile(path.Join(dir, "app.asar"))
}

func isResourcesFolderPatched(dir string) bool {
	return ExistsFile(path.Join(dir, "_app.asar"))
}

func findMatchingInstall(list []any, target *DiscordInstall) (*DiscordInstall, int) {
	if target == nil {
		return nil, -1
	}

	for i, d := range list {
		install := d.(*DiscordInstall)
		if install.path == target.path {
			return install, i
		}
	}

	for i, d := range list {
		install := d.(*DiscordInstall)
		if install.branch == target.branch && install.isFlatpak == target.isFlatpak {
			return install, i
		}
	}

	return nil, -1
}

const (
	ModRustCord = "RustCord"
	ModVencord  = "Vencord"
	ModEquicord = "Equicord"
	ModOther    = "another mod"
)

// InstalledMod reports which client mod has patched this install, or "" if none.
// Patched installs keep the original as _app.asar and replace app.asar with a tiny
// stub that loads the mod's patcher, so the stub's text names the mod.
func (di *DiscordInstall) InstalledMod() string {
	if di.modChecked && di.modCheckedFor == di.isPatched {
		return di.mod
	}
	di.modChecked = true
	di.modCheckedFor = di.isPatched
	di.mod = ""
	if !di.isPatched {
		return ""
	}
	di.mod = detectModFromStub(path.Join(di.resourcesPath, "app.asar"))
	return di.mod
}

func detectModFromStub(stubPath string) string {
	info, err := os.Stat(stubPath)
	// A real Discord app.asar is many megabytes; the patch stub is a few hundred bytes
	if err != nil || info.IsDir() || info.Size() > 64*1024 {
		return ModOther
	}
	data, err := os.ReadFile(stubPath)
	if err != nil {
		return ModOther
	}
	text := strings.ToLower(string(data))
	switch {
	case strings.Contains(text, "rustcord"):
		return ModRustCord
	case strings.Contains(text, "equicord"):
		return ModEquicord
	case strings.Contains(text, "vencord"):
		return ModVencord
	default:
		return ModOther
	}
}
