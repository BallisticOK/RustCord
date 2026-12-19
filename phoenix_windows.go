/*
 * SPDX-License-Identifier: GPL-3.0
 * RustCord Installer, a cross platform gui/cli app for installing RustCord
 * Copyright (c) 2026 RustCord contributors
 */

package main

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	path "path/filepath"
	"strings"
	"syscall"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

// Written by the setup of RustCord for the new Discord (its NSIS script).
const phoenixUninstallKey = `Software\Microsoft\Windows\CurrentVersion\Uninstall\RustCord`

func phoenixSupported() bool {
	// The 32-bit command line installer also runs on 64-bit Windows, which then names the real one here.
	arch := os.Getenv("PROCESSOR_ARCHITEW6432")
	if arch == "" {
		arch = os.Getenv("PROCESSOR_ARCHITECTURE")
	}
	return strings.EqualFold(arch, "AMD64")
}

func readPhoenixKey(name string) string {
	key, err := registry.OpenKey(registry.CURRENT_USER, phoenixUninstallKey, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer func() { _ = key.Close() }()
	value, _, err := key.GetStringValue(name)
	if err != nil {
		return ""
	}
	return strings.Trim(value, `"`)
}

func phoenixDir() string {
	dir := readPhoenixKey("InstallLocation")
	if dir == "" || !ExistsFile(path.Join(dir, "rustcord.exe")) {
		return ""
	}
	return dir
}

func InstalledPhoenixVersion() string {
	if phoenixDir() == "" {
		return ""
	}
	return readPhoenixKey("DisplayVersion")
}

func runHidden(exe string, args ...string) error {
	cmd := exec.Command(exe, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: windows.CREATE_NO_WINDOW}
	out, err := cmd.CombinedOutput()
	Log.Debug("Ran", exe, args, "\n"+string(out))
	if err != nil {
		lines := strings.Split(strings.TrimSpace(string(out)), "\n")
		return fmt.Errorf("%s: %w\n%s", path.Base(exe), err, lines[len(lines)-1])
	}
	return nil
}

func installPhoenix() error {
	tmp, err := os.MkdirTemp("", "rustcord-setup-")
	if err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(tmp) }()

	Log.Info("Downloading RustCord for the new Discord app...")
	setup, err := downloadPhoenixSetup(LatestPhoenix, tmp)
	if err != nil {
		return err
	}
	if err = runHidden(setup, "/S"); err != nil {
		return err
	}
	dir := phoenixDir()
	if dir == "" {
		return errors.New("the setup finished, but RustCord isn't there")
	}
	Log.Info("Setting up RustCord. Choose Yes if Windows asks about a certificate.")
	if err = runHidden(path.Join(dir, "rustcord.exe"), "setup", "--accept-terms", "--channel", "phoenix"); err != nil {
		return err
	}
	Log.Info("RustCord is ready. Open Discord with the \"Discord Phoenix (RustCord)\" shortcut.")
	return nil
}

func uninstallPhoenix() error {
	dir := phoenixDir()
	if dir == "" {
		return nil
	}
	// With _?= the uninstaller runs in place, so we can wait for it. It can't delete itself then.
	// NSIS wants that argument last and without quotes, even when the path has spaces.
	exe := path.Join(dir, "uninstall.exe")
	cmd := exec.Command(exe)
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CmdLine:       `"` + exe + `" /S _?=` + dir,
		CreationFlags: windows.CREATE_NO_WINDOW,
	}
	if err := cmd.Run(); err != nil {
		return err
	}
	_ = os.Remove(exe)
	_ = os.Remove(dir) // only goes when it's empty
	return nil
}

// phoenixLauncher swaps Discord's own new app for RustCord's way of starting it.
func phoenixLauncher(exe string) (string, []string, bool) {
	if !strings.HasPrefix(strings.ToLower(path.Base(path.Dir(exe))), "phoenix-") {
		return "", nil, false
	}
	dir := phoenixDir()
	if dir == "" {
		return "", nil, false
	}
	return path.Join(dir, "rustcord.exe"), []string{"launch", "--channel", "phoenix"}, true
}
