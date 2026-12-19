# rustcord-installer-gui

The RustCord installer window (`rustcord-installer`, stage 1.4.3): terms of use, install / repair /
uninstall per Discord client, and plugin packages, without a terminal. All changes to the machine go
through `rustcord-installer`, the same code `rustcord setup` and `rustcord uninstall` run.

The window starts the `rustcord` binary for autostart, shortcuts and "Open Discord", so ship both
files in one folder (or point `RUSTCORD_BIN` at it).

```bash
cargo build -p rustcord-cli -p rustcord-installer-gui
./target/debug/rustcord-installer                    # the real thing
./target/debug/rustcord-installer --dry-run --demo   # sandbox + two made-up Discord installs
./target/debug/rustcord-installer --dry-run --open path/to/plugin.zip
```

`--dry-run` keeps every folder under `RUSTCORD_GUI_SANDBOX` (default `<temp>/rustcord-gui-dry-run`)
and simulates the trust store, registry, launchd and systemd; nothing outside the sandbox changes.

Look: one palette in `src/theme.rs`, motion in `src/motion.rs` (interruptible tweens, custom
easing, "Reduce motion" in Settings). Font: Onest (SIL OFL 1.1, `LICENSES/OFL-onest.txt`); icons:
Phosphor (MIT, through `egui-phosphor`).
