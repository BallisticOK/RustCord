//go:build !windows

/*
 * SPDX-License-Identifier: GPL-3.0
 * RustCord Installer, a cross platform gui/cli app for installing RustCord
 * Copyright (c) 2026 RustCord contributors
 */

package main

import "errors"

// On Linux and macOS, RustCord for the new Discord comes as its own package for now.
var errPhoenixWindowsOnly = errors.New("only supported on Windows so far")

func phoenixSupported() bool { return false }

func InstalledPhoenixVersion() string { return "" }

func installPhoenix() error { return errPhoenixWindowsOnly }

func uninstallPhoenix() error { return errPhoenixWindowsOnly }
