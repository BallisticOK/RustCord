#!/usr/bin/env bash
# Give the installers their release names. cargo-packager names the NSIS .exe and the .deb after the
# main binary (rustcord-installer_<version>_x64-setup.exe, rustcord-installer_<version>_amd64.deb)
# and cargo-generate-rpm writes rustcord-<version>-1.x86_64.rpm; users get RustCord_<version>_...
# like the .dmg, which already uses the product name. The updater looks for exactly these names
# (`rustcord_installer::update::asset_name`). Run after packaging; idempotent.
# Usage: bash scripts/package/name-files.sh [dir]   (default: target/packages)
set -euo pipefail
cd "${1:-target/packages}"
shopt -s nullglob
for f in rustcord-installer_*.exe rustcord-installer_*.dmg rustcord-installer_*.deb; do
  mv -f -- "$f" "RustCord_${f#rustcord-installer_}"
  echo "RustCord_${f#rustcord-installer_}"
done
for f in rustcord-*-*.x86_64.rpm; do
  v=${f#rustcord-}
  v=${v%-*.x86_64.rpm}
  mv -f -- "$f" "RustCord_${v}_x86_64.rpm"
  echo "RustCord_${v}_x86_64.rpm"
done
