/*
 * SPDX-License-Identifier: GPL-3.0
 * RustCord Installer, a cross platform gui/cli app for installing RustCord
 * Copyright (c) 2023 Vendicated and Vencord contributors
 */

package main

import (
	"errors"
	"os"
	"os/exec"
	path "path/filepath"
	"runtime"
	"strings"
)

var BaseDir string
var FilesDir string
var FilesDirErr error
var Patcher string

func init() {
	if dir := os.Getenv("RUSTCORD_USER_DATA_DIR"); dir != "" {
		Log.Debug("Using RUSTCORD_USER_DATA_DIR")
		BaseDir = dir
	} else if dir = os.Getenv("DISCORD_USER_DATA_DIR"); dir != "" {
		Log.Debug("Using DISCORD_USER_DATA_DIR/../RustCordData")
		BaseDir = path.Join(dir, "..", "RustCordData")
	} else {
		Log.Debug("Using UserConfig")
		configDir, err := os.UserConfigDir()
		Log.FatalIfErr(err)
		BaseDir = path.Join(configDir, "RustCord")
	}
	FilesDir = path.Join(BaseDir, "dist")
	if !ExistsFile(FilesDir) {
		FilesDirErr = os.MkdirAll(FilesDir, 0755)
		if FilesDirErr != nil {
			Log.Error("Failed to create", FilesDir, FilesDirErr)
		} else {
			FilesDirErr = FixOwnership(BaseDir)
		}
	}
	Patcher = path.Join(FilesDir, "patcher.js")
}

type DiscordInstall struct {
	path          string // the base path
	branch        string // canary / stable / ...
	resourcesPath string // app-{VERSION}/resources, empty when only the new app is there
	isPatched     bool
	isFlatpak     bool
	isOpenAsar    *bool
	relaunchInfo  *RunningDiscord

	// Discord's new desktop app, see phoenix.go
	phoenixVersion  string
	phoenixRustCord string // version of RustCord set up for it, "" if none
	phoenixDefault  bool   // Discord itself opens the new app
	phoenixAccepted bool
	phoenixSkipped  bool

	// Cached result of InstalledMod, valid while modCheckedFor matches isPatched
	mod           string
	modChecked    bool
	modCheckedFor bool
}

//region Patch

func patchAppAsar(dir string) (err error) {
	appAsar := path.Join(dir, "app.asar")
	_appAsar := path.Join(dir, "_app.asar")

	var renamesDone [][]string
	defer func() {
		if err != nil && len(renamesDone) > 0 {
			Log.Error("Failed to patch. Undoing partial patch")
			for _, rename := range renamesDone {
				if innerErr := os.Rename(rename[1], rename[0]); innerErr != nil {
					Log.Error("Failed to undo partial patch. This install is probably bricked.", innerErr)
				} else {
					Log.Info("Successfully undid all changes")
				}
			}
		}
	}()

	Log.Debug("Renaming", appAsar, "to", _appAsar)
	if err := os.Rename(appAsar, _appAsar); err != nil {
		err = CheckIfErrIsCauseItsBusyRn(err)
		Log.Error(err.Error())
		return err
	}
	renamesDone = append(renamesDone, []string{appAsar, _appAsar})

	Log.Debug("Writing custom app.asar to", appAsar)
	if err := WriteAppAsar(appAsar, Patcher); err != nil {
		return err
	}

	return nil
}

func (di *DiscordInstall) patchElectron() error {
	Log.Info("Patching " + di.path + "...")
	if LatestHash != InstalledHash {
		if err := InstallLatestBuilds(); err != nil {
			return nil // already shown dialog so don't return same error again
		}
	}

	PreparePatch(di)

	if di.isPatched {
		Log.Info(di.path, "is already patched. Unpatching first...")
		if err := di.unpatchElectron(); err != nil {
			if errors.Is(err, os.ErrPermission) {
				return err
			}
			return errors.New("patch: Failed to unpatch already patched install '" + di.path + "':\n" + err.Error())
		}
	}

	if err := patchAppAsar(di.resourcesPath); err != nil {
		return err
	}

	Log.Info("Successfully patched", di.path)
	di.isPatched = true

	if di.isFlatpak {
		name := getFlatpakAppId(di.path)

		Log.Debug("This is a flatpak. Trying to grant the Flatpak access to", FilesDir+"...")

		isSystemFlatpak := strings.HasPrefix(di.path, "/var")
		var args []string
		if !isSystemFlatpak {
			args = append(args, "--user")
		}
		args = append(args, "override", name, "--filesystem="+FilesDir)
		fullCmd := "flatpak " + strings.Join(args, " ")

		Log.Debug("Running", fullCmd)

		var err error
		if !isSystemFlatpak && os.Getuid() == 0 {
			// We are operating on a user flatpak but are root
			actualUser := os.Getenv("SUDO_USER")
			Log.Debug("This is a user install but we are root. Using su to run as", actualUser)
			cmd := exec.Command("su", "-", actualUser, "-c", "sh", "-c", fullCmd)
			cmd.Stdout = os.Stdout
			cmd.Stderr = os.Stderr
			err = cmd.Run()
		} else {
			cmd := exec.Command("flatpak", args...)
			cmd.Stdout = os.Stdout
			cmd.Stderr = os.Stderr
			err = cmd.Run()
		}
		if err != nil {
			return errors.New("Failed to grant Discord Flatpak access to " + FilesDir + ": " + err.Error())
		}
	}
	return nil
}

//endregion

// region Unpatch

func unpatchAppAsar(dir string) (errOut error) {
	appAsar := path.Join(dir, "app.asar")
	appAsarTmp := path.Join(dir, "app.asar.tmp")
	_appAsar := path.Join(dir, "_app.asar")

	var renamesDone [][]string
	defer func() {
		if errOut != nil && len(renamesDone) > 0 {
			Log.Error("Failed to unpatch. Undoing partial unpatch")
			for _, rename := range renamesDone {
				if innerErr := os.Rename(rename[1], rename[0]); innerErr != nil {
					Log.Error("Failed to undo partial unpatch. This install is probably bricked.", innerErr)
				} else {
					Log.Info("Successfully undid all changes")
				}
			}
		} else if errOut == nil {
			if innerErr := os.RemoveAll(appAsarTmp); innerErr != nil {
				Log.Warn("Failed to delete temporary app.asar (patch folder) backup. This is whatever but you might want to delete it manually.", innerErr)
			}
		}
	}()

	Log.Debug("Deleting", appAsar)
	if err := os.Rename(appAsar, appAsarTmp); err != nil {
		err = CheckIfErrIsCauseItsBusyRn(err)
		Log.Error(err.Error())
		errOut = err
	} else {
		renamesDone = append(renamesDone, []string{appAsar, appAsarTmp})
	}

	Log.Debug("Renaming", _appAsar, "to", appAsar)
	if err := os.Rename(_appAsar, appAsar); err != nil {
		err = CheckIfErrIsCauseItsBusyRn(err)
		Log.Error(err.Error())
		errOut = err
	} else {
		renamesDone = append(renamesDone, []string{_appAsar, appAsar})
	}
	return
}

func (di *DiscordInstall) unpatchElectron() error {
	Log.Info("Unpatching " + di.path + "...")

	PreparePatch(di)

	if err := unpatchAppAsar(di.resourcesPath); err != nil {
		return err
	}

	if err := restoreDiscordIcon(di.resourcesPath); err != nil {
		// Not worth failing the uninstall over
		Log.Warn("Couldn't put Discord's icon back on its shortcuts:", err)
	}

	Log.Info("Successfully unpatched", di.path)
	di.isPatched = false
	return nil
}

// RustCord points Discord's shortcuts on Windows at its own icon file.
// Replacing that file's contents gives them Discord's icon back without touching the shortcuts.
func restoreDiscordIcon(resourcesPath string) error {
	rustCordIcon := path.Join(BaseDir, "icons", "app.ico")
	if runtime.GOOS != "windows" || !ExistsFile(rustCordIcon) {
		return nil
	}

	// resourcesPath is Discord/app-1.0.0/resources
	discordIcon, err := os.ReadFile(path.Join(resourcesPath, "..", "..", "app.ico"))
	if err != nil {
		return err
	}
	return os.WriteFile(rustCordIcon, discordIcon, 0644)
}

//endregion
