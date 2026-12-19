/*
 * SPDX-License-Identifier: GPL-3.0
 * RustCord Installer, a cross platform gui/cli app for installing RustCord
 * Copyright (c) 2023 Vendicated and Vencord contributors
 */

package main

import (
	"rustcordinstaller/buildinfo"
)

const ReleaseUrl = "https://api.github.com/repos/BallisticOK/RustCord/releases/tags/devbuild"
const ReleaseUrlFallback = ReleaseUrl // no mirror yet; equal urls disable the retry
// Always holds the newest RustCord for Discord's new (Rust) app
const PhoenixReleaseUrl = "https://api.github.com/repos/BallisticOK/RustCord/releases/tags/phoenix"
const InstallerReleaseUrl = "https://api.github.com/repos/BallisticOK/RustCord/releases/latest"
const InstallerReleaseUrlFallback = InstallerReleaseUrl

var UserAgent = "RustCordInstaller/" + buildinfo.InstallerGitHash + " (https://github.com/BallisticOK/RustCord/tree/installer)"

var LinuxDiscordNames = []string{
	"Discord",
	"DiscordPTB",
	"DiscordCanary",
	"DiscordDevelopment",
	"discord",
	"discordptb",
	"discordcanary",
	"discorddevelopment",
	"discord-ptb",
	"discord-canary",
	"discord-development",
	// Flatpak
	"com.discordapp.Discord",
	"com.discordapp.DiscordPTB",
	"com.discordapp.DiscordCanary",
	"com.discordapp.DiscordDevelopment",
}
