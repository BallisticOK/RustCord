/*
 * SPDX-License-Identifier: GPL-3.0
 * RustCord Installer, a cross platform gui/cli app for installing RustCord
 * Copyright (c) 2026 RustCord contributors
 */

package main

// Discord's new desktop app ("Phoenix") is one native program without app.asar, so it needs its own
// version of RustCord (branch `phoenix`). Both apps can sit side by side in the same Discord folder.

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	path "path/filepath"
	"regexp"
	"strconv"
	"strings"
)

// PhoenixRelease is what the newest RustCord for the new Discord offers; empty until one is published.
type PhoenixRelease struct {
	Version string
	File    string
	URL     string
	SumsURL string
}

var LatestPhoenix PhoenixRelease

var phoenixSetupName = regexp.MustCompile(`^RustCord_(\d+\.\d+\.\d+)_x64-setup\.exe$`)

// PhoenixTerms is shown before RustCord is added to the new Discord for the first time.
const PhoenixTerms = "Your Discord has the new desktop app. RustCord for it is experimental and not recommended\n" +
	"for everyday use \u2014 try it on a spare account.\n\n" +
	"RustCord makes a certificate on this computer so plugins can read your own Discord traffic.\n" +
	"It never leaves your computer and only works for Discord's addresses.\n" +
	"Windows will ask you to allow it. Choose Yes.\n\n" +
	"RustCord also starts with Windows and adds a \"Discord Phoenix (RustCord)\" shortcut.\n" +
	"Open Discord with that shortcut to use RustCord.\n\n" +
	"Client mods are against Discord's rules, so your account could be limited or banned."

func getJSON(url string, out any) error {
	res, err := httpGet(url)
	if err != nil {
		return err
	}
	defer func() { _ = res.Body.Close() }()
	return json.NewDecoder(res.Body).Decode(out)
}

func httpGet(url string) (*http.Response, error) {
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", UserAgent)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	if res.StatusCode >= 300 {
		_ = res.Body.Close()
		return nil, errors.New(res.Status)
	}
	return res, nil
}

// fetchPhoenixRelease never blocks the normal install: without a release the new app just isn't offered.
func fetchPhoenixRelease() {
	if !phoenixSupported() {
		return
	}
	var data GithubRelease
	if err := getJSON(PhoenixReleaseUrl, &data); err != nil {
		Log.Debug("No RustCord for the new Discord available:", err)
		return
	}
	LatestPhoenix = pickPhoenixRelease(&data)
	Log.Debug("Latest RustCord for the new Discord is", LatestPhoenix.Version)
}

func pickPhoenixRelease(data *GithubRelease) (best PhoenixRelease) {
	sums := ""
	for _, asset := range data.Assets {
		if asset.Name == "SHA256SUMS" {
			sums = asset.DownloadURL
		}
		if m := phoenixSetupName.FindStringSubmatch(asset.Name); m != nil && compareVersions(m[1], best.Version) > 0 {
			best = PhoenixRelease{Version: m[1], File: asset.Name, URL: asset.DownloadURL}
		}
	}
	if sums == "" {
		return PhoenixRelease{}
	}
	best.SumsURL = sums
	return best
}

// compareVersions compares dotted numbers; a missing version is the oldest.
func compareVersions(a, b string) int {
	as, bs := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < max(len(as), len(bs)); i++ {
		x, y := -1, -1
		if i < len(as) {
			if n, err := strconv.Atoi(as[i]); err == nil {
				x = n
			}
		}
		if i < len(bs) {
			if n, err := strconv.Atoi(bs[i]); err == nil {
				y = n
			}
		}
		if x != y {
			return Ternary(x > y, 1, -1)
		}
	}
	return 0
}

// findPhoenix returns the newest phoenix-<version> in a Discord folder, "" if there is none.
func findPhoenix(discordDir string) (version string) {
	entries, err := os.ReadDir(discordDir)
	if err != nil {
		return ""
	}
	for _, entry := range entries {
		v, ok := strings.CutPrefix(entry.Name(), "phoenix-")
		if !ok || !entry.IsDir() || !ExistsFile(path.Join(discordDir, entry.Name(), "Discord.exe")) {
			continue
		}
		if compareVersions(v, version) > 0 {
			version = v
		}
	}
	return version
}

var distributionLine = regexp.MustCompile(`(?m)^\s*distribution\s*=\s*"phoenix"`)

// opensPhoenix tells whether Discord's own launcher starts the new app.
func opensPhoenix(discordDir string) bool {
	data, err := os.ReadFile(path.Join(discordDir, "launcher_settings.toml"))
	return err == nil && distributionLine.Match(data)
}

func (di *DiscordInstall) hasElectron() bool {
	return di.resourcesPath != ""
}

// canUsePhoenix is true when this Discord has the new app and there is a RustCord for it.
func (di *DiscordInstall) canUsePhoenix() bool {
	return di.phoenixVersion != "" && LatestPhoenix.URL != ""
}

func (di *DiscordInstall) phoenixInstalled() bool {
	return di.phoenixRustCord != ""
}

func (di *DiscordInstall) phoenixOutdated() bool {
	return di.canUsePhoenix() && di.phoenixInstalled() &&
		compareVersions(LatestPhoenix.Version, di.phoenixRustCord) > 0
}

func (di *DiscordInstall) needsPhoenixConsent() bool {
	return di.canUsePhoenix() && !di.phoenixInstalled() && !di.phoenixAccepted && !di.phoenixSkipped
}

func (di *DiscordInstall) patch() error {
	withPhoenix := di.canUsePhoenix() && !di.phoenixSkipped && !di.needsPhoenixConsent()
	if !di.hasElectron() && !withPhoenix {
		return errors.New("This Discord only has the new app, and RustCord for it was not set up")
	}
	if di.hasElectron() {
		if err := di.patchElectron(); err != nil {
			return err
		}
	}
	if withPhoenix {
		PreparePatch(di)
		if err := installPhoenix(); err != nil {
			return fmt.Errorf("RustCord couldn't be added to the new Discord app: %w", err)
		}
		di.phoenixRustCord = InstalledPhoenixVersion()
	}
	return nil
}

func (di *DiscordInstall) unpatch() error {
	hadPhoenix := di.phoenixInstalled()
	if di.hasElectron() && (di.isPatched || !hadPhoenix) {
		if err := di.unpatchElectron(); err != nil {
			return err
		}
	}
	if hadPhoenix {
		PreparePatch(di)
		if err := uninstallPhoenix(); err != nil {
			return fmt.Errorf("RustCord couldn't be removed from the new Discord app: %w", err)
		}
		di.phoenixRustCord = ""
	}
	return nil
}

// downloadPhoenixSetup saves the setup in dir and checks it against the release's checksums.
func downloadPhoenixSetup(rel PhoenixRelease, dir string) (string, error) {
	res, err := httpGet(rel.SumsURL)
	if err != nil {
		return "", err
	}
	want := findChecksum(res.Body, rel.File)
	_ = res.Body.Close()
	if want == "" {
		return "", errors.New("the download has no checksum")
	}

	res, err = httpGet(rel.URL)
	if err != nil {
		return "", err
	}
	defer func() { _ = res.Body.Close() }()
	file := path.Join(dir, rel.File)
	out, err := os.Create(file)
	if err != nil {
		return "", err
	}
	hash := sha256.New()
	_, err = io.Copy(io.MultiWriter(out, hash), res.Body)
	if closeErr := out.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return "", err
	}
	if got := hex.EncodeToString(hash.Sum(nil)); got != want {
		return "", errors.New("the download is damaged, please try again")
	}
	return file, nil
}

func findChecksum(r io.Reader, name string) string {
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) == 2 && strings.TrimPrefix(fields[1], "*") == name && len(fields[0]) == 64 {
			return strings.ToLower(fields[0])
		}
	}
	return ""
}
