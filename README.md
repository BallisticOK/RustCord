# RustCord for Discord's new Rust app

This is the version of RustCord for the new Discord desktop app, also called Phoenix. The older
Discord app uses the [`main`](https://github.com/BallisticOK/RustCord/tree/main) branch. The RustCord
installer picks the right one for you: https://rustcord.site/download

It is a modified version of [PhoeCord](https://github.com/Nanda070/phoecord) by Nanda070 and its
contributors, who did the hard work of making plugins and themes possible in the new app. Thank you!

## What RustCord changes

- RustCord's name, icons, folders and links
- No plugins that unlock Nitro features or fake quest progress
- No way around Discord's early access: your account needs access to the new app
- Its own releases, with tags that start with `phoenix-v`

## Good to know

- Client mods are against Discord's Terms of Service. See [TERMS.md](TERMS.md).
- RustCord makes a certificate on your computer so plugins can read your own Discord traffic. It
  stays on your computer and only works for Discord's addresses.
- Discord updates this app often. After an update, some on-screen features can stop working until
  RustCord catches up.

## Working on it

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
python -I scripts/check_i18n.py
bash rustcord/sync-upstream.sh   # bring in PhoeCord's newest fixes
```

Where things live: [docs/CODE_MAP.md](docs/CODE_MAP.md).

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE), [NOTICE](NOTICE) and [LICENSES](LICENSES).
