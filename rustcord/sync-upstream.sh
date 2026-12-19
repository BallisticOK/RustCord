#!/usr/bin/env bash
# Brings PhoeCord's newest fixes into RustCord for the Rust app. Run on a clean `phoenix` branch.
# `phoecord-rebranded` always holds a pure rebrand of PhoeCord, so the merge only ever has to deal
# with what RustCord really changed.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "commit or stash your changes first" >&2; exit 1; }
git remote get-url upstream >/dev/null 2>&1 || git remote add upstream https://github.com/Nanda070/phoecord.git
git fetch --no-tags upstream main
new=$(git rev-parse upstream/main)
if git merge-base --is-ancestor "$new" phoenix; then echo "already up to date"; exit 0; fi
base=$(git rev-parse phoecord-rebranded 2>/dev/null || git rev-parse origin/phoecord-rebranded)
work=$(mktemp -d)
trap 'git worktree remove --force "$work/tree" 2>/dev/null || true; rm -rf "$work"' EXIT
git worktree add -q --detach "$work/tree" "$new"
mkdir -p "$work/tree/rustcord"
cp rustcord/rebrand.py "$work/tree/rustcord/"
(cd "$work/tree" && python rustcord/rebrand.py && git add -A)
tree=$(git -C "$work/tree" write-tree)
commit=$(git commit-tree "$tree" -p "$base" -p "$new" -m "Rebrand PhoeCord $(git rev-parse --short "$new")")
git update-ref refs/heads/phoecord-rebranded "$commit"
git merge --no-ff phoecord-rebranded -m "Update to PhoeCord $(git rev-parse --short "$new")"
echo "merged: run the checks, then push phoenix and phoecord-rebranded"
