<div align="center">

# RustCord for Discord's new Rust app

**Plugins, themes and extra settings for Discord's new native desktop app — the one Discord calls _Phoenix_.**

[![Status: experimental](https://img.shields.io/badge/status-experimental-orange?style=flat-square)](#-experimental--read-this-first)
[![Platform: Windows x64](https://img.shields.io/badge/platform-Windows%20x64-0078D6?style=flat-square&logo=windows)](#supported-setups)
[![Discord: stable](https://img.shields.io/badge/Discord-stable%20(early%20access)-5865F2?style=flat-square&logo=discord&logoColor=white)](#supported-setups)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-3DA639?style=flat-square)](LICENSE)
[![Based on PhoeCord](https://img.shields.io/badge/based%20on-PhoeCord-blueviolet?style=flat-square)](https://github.com/Nanda070/phoecord)

[Download](https://rustcord.site/download) · [Community & support](https://discord.gg/XWh8M3VHC2) · [The Electron client](https://github.com/BallisticOK/RustCord/tree/main) · [How it works](#how-it-works) · [Contributing](#contributing)

</div>

---

> ## ⚠️ Experimental — read this first
>
> This is an **early, experimental build and is not recommended for everyday use.** Discord's new
> app is young and changes fast, and this mod is younger still. Expect rough edges: on some Discord
> builds parts of the interface are not hooked yet, and features can break after a Discord update
> until RustCord catches up.
>
> **Client mods are against Discord's Terms of Service.** Discord can limit, suspend or ban an
> account that uses one. **Use a spare account, and only if you understand that risk.** See
> [TERMS.md](TERMS.md).
>
> Want to help make it solid? That's exactly what this branch is for — see **[Contributing](#contributing)**.

---

## What this is

RustCord is a Discord client mod: plugins, themes and extra settings. It comes in two completely
separate builds, because Discord now ships two completely different desktop apps:

| Build | Branch | For | Made with |
|---|---|---|---|
| **Electron client** | [`main`](https://github.com/BallisticOK/RustCord/tree/main) | The classic Discord desktop app (Electron / JavaScript) | TypeScript, React |
| **This one — Phoenix** | [`phoenix`](https://github.com/BallisticOK/RustCord/tree/phoenix) | Discord's new native app (one Rust/GPUI program, no JavaScript) | Rust |

They share no code. The two apps work in fundamentally different ways, so the old client's plugins
and themes **cannot** load in the new app — this is a separate, native project.

The [RustCord installer](https://rustcord.site/download) detects which Discord app you have and sets
up the right build automatically. If you have both, it can set up both.

This build is a rebrand of, and builds directly on, **[PhoeCord](https://github.com/Nanda070/phoecord)**
by Nanda070 and its contributors (GPL-3.0), who did the hard engineering of making plugins and
themes possible inside the native app. Thank you. ❤️

### What RustCord changes vs. PhoeCord

- RustCord's name, icons, data folders and links.
- **No** plugins that unlock Nitro features or fake quest progress (FakeNitro, FakeProfileThemes,
  QuestMaster stay archived; the early-access bypass is off — your account needs real access to the
  new app).
- Its own releases, tagged `phoenix-v…`.
- Credits, licences and the original authors' names are kept intact.

---

## Install

### The easy way (recommended)

Run the normal **[RustCord installer](https://rustcord.site/download)**. It detects Discord's new
app, explains what it will do, asks for a clear yes, and sets everything up. Setting up the new app
is strictly **opt-in**.

### Manually

1. Grab the setup from the latest [**`phoenix`** release](https://github.com/BallisticOK/RustCord/releases/tag/phoenix)
   (`RustCord_<version>_x64-setup.exe`). Releases are **unsigned**, so verify it against
   `SHA256SUMS` on the release page.
2. Run the setup, then from a terminal:
   ```sh
   "%LOCALAPPDATA%\RustCord\rustcord.exe" setup --channel phoenix
   ```
   This writes the config, creates and trusts the local certificate (Windows will ask — choose
   **Yes**), adds the **“Discord Phoenix (RustCord)”** shortcut, and sets RustCord to start with
   Windows.
3. Quit Discord fully, then open it with the **“Discord Phoenix (RustCord)”** shortcut (or
   `rustcord launch --channel phoenix`).

> Opening Discord the *normal* way still gives you plain Discord. Use the RustCord shortcut to get
> the mod.

---

## How it works

The new app is one native, signed program with no JavaScript and no plugin system of its own, so
RustCord reaches it from the outside in two cooperating layers:

```mermaid
flowchart LR
    subgraph PC["Your computer (nothing leaves it)"]
        R["RustCord<br/>local proxy<br/>127.0.0.1:18463"]
        subgraph D["Discord (Phoenix)"]
            L["RustCord loader<br/>(in-process UI layer)"]
        end
    end
    D -- "HTTPS / gateway traffic" --> R
    R -- "network plugins" --> R
    R == "started with the loader" ==> D
    R <-. "local pipe" .-> L
    R -- "rest of the traffic, untouched" --> Discord["Discord's servers"]
```

1. **A local TLS proxy** on `127.0.0.1` (default port `18463`). RustCord creates a small certificate
   authority on your computer that is only valid for `discord.com`, `discordapp.com` and
   `discord.gg`, trusts it in your user certificate store, and launches Discord pointed at the
   proxy. The proxy reads **only** Discord's own API and gateway traffic, on this machine; everything
   else passes through untouched. This powers the **network plugins** (blocking tracking, editing
   messages you send, and so on).
2. **An in-process loader.** When RustCord starts Discord, it loads the RustCord library into the
   app before Discord runs its own code. The loader finds the places it needs inside the running
   client and draws RustCord's own interface — settings pages, themes, on-screen plugins. Nothing is
   copied into Discord's folder, so Discord's own updates don't undo it.

### Graceful degradation

Discord doesn't publish where anything is inside the binary, so for each build the loader locates
its hook points **structurally** from the client's own code. On most builds nearly everything
resolves; when a spot can't be found after an update, only the features that needed it switch off —
the rest keeps working, and the app never crashes for lack of a hook. A signature hot-fix
(`rustcord signatures`) can restore them without a new release.

---

## Features

Over **140 plugins** are ported, and **10 themes** ship in the box. Manage them from the RustCord
pages inside Discord's own Settings, or from the command line.

### Themes

`default` · `light` · `high-contrast` · `midnight` · `clearvision` · `system24` ·
`catppuccin-latte` · `catppuccin-frappe` · `catppuccin-macchiato` · `catppuccin-mocha`

Pick one in **Settings → Themes** (it applies live), or drop a `theme.toml` next to your config.
You can turn a Vencord CSS theme's colours into a `theme.toml` with `rustcord theme import`.

<details>
<summary><b>A taste of the plugins</b> (click to expand)</summary>

Quality-of-life: `message_logger`, `quick_reply`, `typing_indicator`, `member_count`,
`platform_indicators`, `image_zoom`, `pin_dms`, `call_timer`, `character_counter`,
`spotify_controls`, `translate`, `view_icons`, `read_all_notifications_button`, `jump_to_top`,
`sort_friend_requests`, `show_me_your_name`, `role_color_everywhere`, `irc_colors` …

Privacy: `no_track` (on by default), `silent_typing`, `clear_urls`, `anonymise_file_names`,
`platform_indicators`, `fake_deafen` …

Fun: `oneko` (a cat that follows your mouse), `petpet`, `usrbg`, `decor`, `global_badges` …

Run `rustcord plugins` for the full list.
</details>

### Managing it

| Task | Command |
|---|---|
| List plugins and their state | `rustcord plugins` |
| Turn one on / off | `rustcord enable <id>` · `rustcord disable <id>` · `rustcord toggle <id>` |
| Install a community plugin | `rustcord install <id-or-zip-url>` · `rustcord catalog` |
| Bring over your Vencord choices | `rustcord import-vencord` |
| Import a CSS theme's colours | `rustcord theme import <file.css>` |
| Where config / CA / data live | `rustcord paths` |
| Check hooks for your build | `rustcord check` · `rustcord sigs <Discord.exe>` |
| Start Discord with RustCord | `rustcord launch --channel phoenix` |
| Remove everything | `rustcord uninstall` |

Most changes apply live — no restart. A few plugins note *(needs a restart)* or take effect on the
next reconnect (`Ctrl+R`).

---

## Supported setups

- **OS:** Windows, 64-bit. (The proxy layer builds on macOS and Linux, but the installer and the
  in-process loader for the new app are Windows-only for now.)
- **Discord:** the **stable** channel's new app (Phoenix early access). Canary/PTB and non-early-access
  installs are not supported here.
- **Account:** needs real access to Discord's new app — RustCord does not bypass early access.

## Updating

This build **does not update itself** (it carries no update-signing key). The RustCord installer is
what offers and applies new versions. Each push to `phoenix` publishes a prerelease
`phoenix-v1.4.<build>` plus a rolling **`phoenix`** release that always points at the newest build.

## Privacy & safety

- **No telemetry.** Nothing is sent to the developers or anyone else.
- The local certificate **never leaves your computer** and signs only for Discord's domains.
- Secrets you enter stay on your device; they are kept out of backups and any Cloud sync.
- Community plugins and themes are reviewed and signed, and WASM plugins run sandboxed with only the
  rights they declare. Native plugins run with full rights — install those only from sources you
  trust.

## Uninstall

```sh
rustcord uninstall
```

Undoes everything `setup` did: removes the certificate from your trust store, restores your startup
settings, and deletes the files it created. Your config is left in place. (You can also remove
“RustCord” from **Windows → Installed apps**.)

---

## Building & development

Rust (stable) with the `wasm32-wasip2` target. Before pushing, the same checks CI runs:

| Check | Command |
|---|---|
| Formatting | `cargo fmt --all --check` |
| Lints | `cargo clippy --workspace --all-targets --locked -- -D warnings` |
| Tests | `cargo test --workspace --locked` |
| Translations | `python -I scripts/check_i18n.py` |

Building the installer package locally (optional):

```sh
cd crates/rustcord-installer-gui && cargo packager --release -f nsis
```

Keeping up with upstream PhoeCord fixes:

```sh
bash rustcord/sync-upstream.sh    # re-runs the scripted rebrand, then merges
```

The rebrand itself (names, links, data folders — never credits or licences) lives in
[`rustcord/rebrand.py`](rustcord/rebrand.py); behaviour changes are ordinary commits on `phoenix`.
Where everything lives: [docs/CODE_MAP.md](docs/CODE_MAP.md).

---

## Contributing

**Help is genuinely welcome — this is community work in the open.** The most useful things right now:

- **Signature / hook fixes** when a Discord update breaks an on-screen feature. `rustcord sigs
  <Discord.exe>` shows what resolves on a build, and the loader's hook locators live under
  `crates/rustcord-loader/src/`.
- **Testing on different Discord builds** and reporting what works and what doesn't.
- **Plugins and themes.** See the [plugin docs](docs/plugins/) and the SDK example in
  [`examples/hello-plugin`](examples/hello-plugin).

Open an issue or PR on [BallisticOK/RustCord](https://github.com/BallisticOK/RustCord), or come say
hi in the [Discord](https://discord.gg/XWh8M3VHC2). By contributing you agree your work is licensed
under GPL-3.0-or-later.

## Credits & licence

Built on **[PhoeCord](https://github.com/Nanda070/phoecord)** by Nanda070 and contributors, which in
turn stands on the shoulders of the Vencord and wider Discord-mod communities. Plugin authors,
theme authors and the original copyright holders are credited in [NOTICE](NOTICE) and throughout the
source — please keep that intact.

Licensed under **GPL-3.0-or-later**. See [LICENSE](LICENSE), [NOTICE](NOTICE) and
[LICENSES/](LICENSES).

<div align="center"><sub>Not affiliated with, endorsed by or supported by Discord Inc. “Discord” is a trademark of its owner.</sub></div>
