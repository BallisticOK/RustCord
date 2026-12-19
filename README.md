<div align="center">

# RustCord Installer

**One click to put [RustCord](https://github.com/BallisticOK/RustCord) on your Discord — and take it off just as cleanly.**

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-3DA639?style=flat-square)](LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-5865F2?style=flat-square)](https://rustcord.site/download)
[![Forked from Vencord Installer](https://img.shields.io/badge/forked%20from-Vencord%20Installer-ED4245?style=flat-square)](https://github.com/Vencord/Installer)

[Download](https://rustcord.site/download) · [Building](#building-from-source) · [The whole project](https://github.com/BallisticOK/RustCord/tree/main#the-rustcord-project)

</div>

<img width="1777" alt="RustCord Installer" src="https://github.com/user-attachments/assets/8d439d1f-b6c9-40f0-9008-e0d8fddf8a44" />

---

The installer finds your Discord, shows what it will do, and patches it with RustCord — with a GUI
for most people and a CLI for scripts and servers.

## What it does

- **Finds every Discord you have** — Stable, Canary, PTB — and shows each one's state.
- **Patches and unpatches** in place, cleanly and reversibly.
- **Detects Discord's new Rust app (_Phoenix_)** and, if you want it, sets up the separate
  [experimental RustCord build](https://github.com/BallisticOK/RustCord/tree/phoenix) for it too.
  This is **opt-in**: it explains the risks and asks for a clear yes first. _(New-app setup is
  Windows-only for now.)_
- **Spots other client mods** (Vencord, Equicord) and offers to swap them for RustCord.
- **Self-updating:** installed copies pull the newest installer release automatically.

## Usage

Download the build for your system from the [releases page](https://github.com/BallisticOK/RustCord/releases/latest)
or [rustcord.site/download](https://rustcord.site/download), run it, and pick the Discord to patch.

- **Windows:** `RustCordInstaller.exe`
- **macOS:** `RustCordInstaller.dmg` (if macOS says it can't check the app, right-click → **Open**)
- **Linux:** `RustCordInstaller-linux` (`chmod +x` it first)

A command-line build (`RustCordInstallerCli…`) ships alongside each GUI build for headless use —
run it with `--help` for options.

## Building from source

### Prerequisites

- The [Go programming language](https://go.dev/doc/install)
- GCC (MinGW on Windows)

<details>
<summary>Linux also needs a couple of dev libraries</summary>

```sh
apt install -y libgl-dev libx11-dev          # Debian/Ubuntu
dnf install libglvnd-devel libX11-devel       # Fedora
```
</details>

### Build

```sh
go mod tidy          # fetch dependencies

make                 # CLI            (or: go build -tags cli)
make GUI=1           # GUI            (or: go build)

go test -tags "static cli" ./...     # the checks CI runs
```

`make` is preferred — it sets version variables and useful build flags — but plain `go build` works
too.

### CI / releasing

Every push to the `installer` branch publishes a release `v1.0.<run>` that the self-updater looks
for. Test a change on another branch without releasing:

```sh
gh workflow run release.yml --ref <your-branch>
```

A commit whose subject contains **`[skip announce]`** releases quietly, with no Discord
announcement. Documentation-only pushes (`**.md`) don't release at all.

## Credits & license

A fork of the [Vencord Installer](https://github.com/Vencord/Installer) by Vendicated and
contributors, licensed under the [GNU GPL v3](LICENSE). Not affiliated with or endorsed by the
Vencord project.
