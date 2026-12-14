# RustCord

![](https://img.shields.io/github/package-json/v/BallisticOK/RustCord?style=for-the-badge&logo=github&logoColor=d3869b&label=&color=1d2021&labelColor=282828)

A Discord client mod, forked from [Vencord](https://github.com/Vendicated/Vencord).

## Features

-   Easy to install
-   [100+ built in plugins](https://github.com/BallisticOK/RustCord/tree/main/src/plugins)
-   Fairly lightweight despite the many inbuilt plugins
-   Browser support: run RustCord in your browser via extension or UserScript
-   Works on any Discord branch: Stable, Canary or PTB
-   Custom CSS and themes: inbuilt css editor with support to import any css files (including BetterDiscord themes)
-   Privacy friendly: blocks Discord analytics & crash reporting out of the box and has no telemetry
-   Settings sync: keep your plugins and their settings synchronised between devices (optional, self-hosted [RustCord Cloud](https://github.com/BallisticOK/RustCord/tree/cloud))

## Discord Phoenix (Rust client)

Discord's new Phoenix client is native Rust (GPUI), not Electron, so the JavaScript patching this codebase
uses cannot run inside it. RustCord currently supports the Electron desktop client and the web/browser client.
Phoenix support is being researched as a separate native component.

## Installing / Uninstalling

Download the [RustCord Installer](https://github.com/BallisticOK/RustCord/releases/latest).

## Building from source

```sh
pnpm install
pnpm build
pnpm inject
```

## Community & Support

[GitHub Discussions](https://github.com/BallisticOK/RustCord/discussions) and [Issues](https://github.com/BallisticOK/RustCord/issues).
Please do not ask the Vencord team for help with RustCord.

## Credits & License

RustCord is a fork of [Vencord](https://github.com/Vendicated/Vencord) by Vendicated and contributors,
and is licensed under the [GNU GPL v3](LICENSE). Original copyright notices are retained in each file.
If you'd like to support the upstream project, consider [sponsoring Vendicated](https://github.com/sponsors/Vendicated).

## Disclaimer

Discord is trademark of Discord Inc. and solely mentioned for the sake of descriptivity.
Mention of it does not imply any affiliation with or endorsement by Discord Inc.
RustCord is not affiliated with or endorsed by the Vencord project.

<details>
<summary>Using RustCord violates Discord's terms of service</summary>

Client modifications are against Discord’s Terms of Service.

If your account is very important to you and it getting disabled would be a disaster for you, you should
probably not use any client mods (not exclusive to RustCord), just to be safe.

</details>
