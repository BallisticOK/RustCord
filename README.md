<div align="center">

# RustCord

**A Discord client mod — plugins, themes and extra settings for the Discord you already use.**

[![Version](https://img.shields.io/github/package-json/v/BallisticOK/RustCord?style=flat-square&logo=github&label=devbuild&color=5865F2)](https://github.com/BallisticOK/RustCord/releases)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-3DA639?style=flat-square)](LICENSE)
[![Forked from Vencord](https://img.shields.io/badge/forked%20from-Vencord-ED4245?style=flat-square)](https://github.com/Vendicated/Vencord)
[![Discord](https://img.shields.io/badge/community-discord.gg-5865F2?style=flat-square&logo=discord&logoColor=white)](https://discord.gg/XWh8M3VHC2)

[Download](https://rustcord.site/download) · [Community & support](https://discord.gg/XWh8M3VHC2) · [Plugins](src/plugins) · [Building](#building-from-source) · [The whole project](#the-rustcord-project)

</div>

---

RustCord is a Discord client mod, forked from [Vencord](https://github.com/Vendicated/Vencord). It
adds plugins, themes and quality-of-life settings to the Discord desktop and web clients, installs
in a click, and keeps itself up to date.

## Features

- **Over 100 plugins** — RustCord's own and the community's (including Vencord's). Browse them under
  [`src/plugins`](src/plugins).
- **Lightweight** despite the long plugin list — nothing you don't enable runs.
- **Runs in your browser too**, via the extension or a UserScript — not just the desktop app.
- **Every Discord branch:** Stable, Canary and PTB.
- **Themes & custom CSS:** a built-in editor that imports any CSS, BetterDiscord themes included.
- **Privacy-friendly:** blocks Discord's analytics and crash reporting out of the box, and has
  **no telemetry** of its own.
- **Settings sync** across devices, optional and self-hostable with
  [RustCord Cloud](https://github.com/BallisticOK/RustCord/tree/cloud).

> **Built-in vs. Community.** Only plugins authored by BallisticOK are labelled *Built-in*; every
> other plugin, Vencord's included, is *Community*. Credit stays with the people who wrote them.

## Install / uninstall

Grab the **[RustCord Installer](https://rustcord.site/download)** — it patches your Discord, and
unpatches it just as cleanly. Installed copies update themselves from the `devbuild` release.

## Discord's new Rust app (Phoenix)

Discord's new desktop app — _Phoenix_ — is one native **Rust/GPUI** program with no JavaScript, so
the patching this client relies on can't run inside it. It has its own, separate RustCord build:

- Branch: [`phoenix`](https://github.com/BallisticOK/RustCord/tree/phoenix) ·
  Release: [`phoenix`](https://github.com/BallisticOK/RustCord/releases/tag/phoenix) (**experimental**).
- The [RustCord Installer](https://rustcord.site/download) detects which Discord app you have — the
  classic Electron one, the new Rust one, or both — and sets up the right build for each.

This repository's `main` branch is the **Electron / browser** client.

## Building from source

```sh
pnpm install
pnpm build        # or: pnpm build --dev  while developing
pnpm inject       # patch your local Discord
pnpm test         # types + desktop & browser builds + lint + formatting + plugin list
```

Writing a plugin? See [`docs`](docs) and the existing plugins under [`src/plugins`](src/plugins).

## The RustCord project

RustCord is one GitHub repository with a branch per part:

| Part | Branch | Made with |
|---|---|---|
| **Client** (this repo) | [`main`](https://github.com/BallisticOK/RustCord/tree/main) | TypeScript, React |
| **Client for the new Rust Discord** | [`phoenix`](https://github.com/BallisticOK/RustCord/tree/phoenix) | Rust |
| **Installer** | [`installer`](https://github.com/BallisticOK/RustCord/tree/installer) | Go |
| **Cloud** (settings sync) | [`cloud`](https://github.com/BallisticOK/RustCord/tree/cloud) | Go, Fiber, Redis |
| **Website** | [`website`](https://github.com/BallisticOK/RustCord/tree/website) | Astro, Svelte |
| **Discord bot** | [`bot`](https://github.com/BallisticOK/RustCord/tree/bot) | Node, discord.js |

## Community & support

[GitHub Discussions](https://github.com/BallisticOK/RustCord/discussions),
[Issues](https://github.com/BallisticOK/RustCord/issues) and the
[Discord server](https://discord.gg/XWh8M3VHC2). Please **don't** ask the Vencord team for help with
RustCord.

## Credits & license

RustCord is a fork of [Vencord](https://github.com/Vendicated/Vencord) by Vendicated and
contributors, licensed under the [GNU GPL v3](LICENSE). Original copyright notices are kept in every
file. To support the upstream project, consider [sponsoring Vendicated](https://github.com/sponsors/Vendicated).

RustCord is not affiliated with or endorsed by the Vencord project.

## Disclaimer

Discord is a trademark of Discord Inc. and is mentioned only for description; this does not imply any
affiliation with or endorsement by Discord Inc.

<details>
<summary><b>Using any client mod breaks Discord's Terms of Service</b></summary>

Modifying the Discord client is against Discord's Terms of Service, and Discord can disable an
account that does it. If your account getting disabled would be a disaster for you, you probably
shouldn't use any client mod (not just RustCord), to be safe.

</details>
