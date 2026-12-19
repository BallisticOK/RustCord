"""Turn a PhoeCord checkout into RustCord for Discord's native (Rust) app.

Run from the repository root on a clean PhoeCord tree: python rustcord/rebrand.py
It only renames and re-points things, so it can be run again on every new PhoeCord
version (see rustcord/sync-upstream.sh). Changes to behaviour are normal commits on
the `phoenix` branch, never in here.

Left alone on purpose: licences, NOTICE, plugin authors, copyright lines and the
"ported from" notes, because the credit belongs to the people who wrote the code.
"""

import hashlib
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO = "BallisticOK/RustCord"
BRANCH = "phoenix"
INVITE = "https://discord.gg/XWh8M3VHC2"
# %APPDATA%\RustCord belongs to RustCord for the Electron app and Windows ignores case,
# so this version must not use a folder called "rustcord" there.
DATA_DIR = "rustcord-native"

# Not needed to build or use it. Their history stays in the PhoeCord repository.
REMOVED = [
    ".github", "site", "research", "README.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md",
    "SECURITY.md", "scripts/gen_decisions.py", "scripts/update_contributors.py",
    "scripts/check.sh", "scripts/check.ps1", "scripts/discord_watch.py",
    "scripts/new-update-key.ps1", "scripts/sign-release.ps1", "docs/AGENTS.md",
    "docs/CLAUDE.md", "docs/DECISIONS.md", "docs/GOVERNANCE.md", "docs/ROADMAP.md",
    "docs/README.md", "docs/phase-1", "docs/phase-2", "docs/phase-2-plugins", "docs/phase-3",
    "docs/research", "docs/re", "docs/superpowers", "docs/releases", "docs/_template",
    "docs/assets", "docs/chain-bench.md", "docs/discord-1.0.9.md",
]

# Never rewritten.
KEEP = re.compile(r"^(LICENSE$|LICENSES/|NOTICE$|rustcord/|Cargo\.lock$)")
# Moved along with their folder, but their text stays: tests check its signature or hash.
KEEP_TEXT = re.compile(r"/tests/fixtures/minisign/|/tests/data/light-first\.toml$")
# Lines that credit someone or say where code came from.
CREDIT = re.compile(r"Copyright|modified for PhoeCord|[Pp]orted from|NOTICE", re.I)

ADDRESSES = [
    (re.compile(r"raw\.githubusercontent\.com/nanda070/phoecord/main", re.I),
     f"raw.githubusercontent.com/{REPO}/{BRANCH}"),
    (re.compile(r"github\.com/nanda070/phoecord", re.I), f"github.com/{REPO}"),
    (re.compile(r"api\.github\.com/repos/nanda070/phoecord", re.I),
     f"api.github.com/repos/{REPO}"),
    (re.compile(r'"nanda070/phoecord"', re.I), f'"{REPO}"'),
    (re.compile(r"https://phoecord\.dev/faq#using"), "https://rustcord.site/support"),
    (re.compile(r"https://phoecord\.dev(/ru)?"), "https://rustcord.site"),
    (re.compile(r"phoecord\.dev"), "rustcord.site"),
    (re.compile(r"https://discord\.gg/dV3pVd2aDY"), INVITE),
]

DATA_DIRS = [
    # dirs::config_dir().join("phoecord") and friends; exe names next to other exes stay.
    (re.compile(r'\.join\("phoecord"\)'), f'.join("{DATA_DIR}")'),
    (re.compile(r'ends_with\("phoecord"\)'), f'ends_with("{DATA_DIR}")'),
    (re.compile(r"((?:%APPDATA%|Application Support|\.local/share|XDG_DATA_HOME|\.config)[/\\]+)"
                r"phoecord(?![-\w])"), rf"\1{DATA_DIR}"),
    # The same folders as plain text in tests.
    (re.compile(r'"(R/data/|/data/xdg/|/run/user/1000/|)phoecord(?=/config\.toml"|/loader\.sock"|(?<=xdg/phoecord)")'),
     rf'"\1{DATA_DIR}'),
]
EXE_JOINS = {"crates/phoecord-installer-gui/src/backend.rs"}

NAMES = [("PhoeCord", "RustCord"), ("phoecord", "rustcord"), ("PHOECORD", "RUSTCORD")]


def rename(text):
    for old, new in NAMES:
        text = text.replace(old, new)
    return text


def fix_plugin_attr(text):
    """`rustcord` begins with `rustc`, a prefix Rust reserves for attributes, so the rebranded
    `#[plugin]` is rejected. The crate is still imported as `rustcord`; only the
    attribute changes to the bare `#[plugin]`, brought in by a `use`. Upstream's own form was
    `#[phoecord::plugin]`, which did not have this problem, so this is purely a rename fallout."""
    if "#[plugin]" not in text:
        return text
    text = text.replace("#[plugin]", "#[plugin]")
    if "use rustcord::{plugin" not in text and "use rustcord::plugin;" not in text:
        text = text.replace("use rustcord::{", "use rustcord::{plugin, ")
    return text


def rewrite(path, text):
    for pattern, new in ADDRESSES:
        text = pattern.sub(new, text)
    if path not in EXE_JOINS:
        for pattern, new in DATA_DIRS:
            text = pattern.sub(new, text)
    text = "".join(
        line if CREDIT.search(line) and "PhoeCord" in line and "phoecord" not in line
        else rename(line)
        for line in text.splitlines(keepends=True)
    )
    return fix_plugin_attr(text)


def note_theme_hashes():
    """Renaming changes the shipped themes, and the loader lists the hash of every shipped text."""
    path = Path("crates/rustcord-loader/src/ui/themes.rs")
    text = path.read_bytes().decode()
    start = text.index("const PREVIOUS:")
    end = text.index("\n];", start)

    def add(m):
        digest = hashlib.sha256(Path(f"themes/{m[2]}.toml").read_bytes()).hexdigest()
        return m[0] if digest in m[0] else f'{m[1]}{m[3].rstrip().rstrip(",")},\n"{digest}",\n]'

    table = re.sub(r'(\(\s*"([\w-]+)",\s*&\[)([^\]]*)\]', add, text[start:end])
    path.write_bytes((text[:start] + table + text[end:]).encode())


def main():
    if not Path("crates/phoecord-cli").is_dir():
        sys.exit("run this on a PhoeCord tree (crates/phoecord-cli not found)")
    for name in REMOVED:
        p = Path(name)
        if p.is_dir():
            shutil.rmtree(p)
        elif p.exists():
            p.unlink()

    files = subprocess.run(["git", "ls-files", "-z"], capture_output=True, check=True)
    files = [f for f in files.stdout.decode().split("\0") if f and os.path.exists(f)]
    for name in files:
        if KEEP.match(name) or KEEP_TEXT.search(name):
            continue
        data = Path(name).read_bytes()
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            continue  # pictures, fonts and recorded binary data
        new = rewrite(name, text)
        if new != text:
            Path(name).write_bytes(new.encode("utf-8"))

    for name in files:
        if KEEP.match(name):
            continue
        target = rename(name)
        if target != name:
            Path(target).parent.mkdir(parents=True, exist_ok=True)
            os.replace(name, target)
    for root, _, _ in os.walk("crates", topdown=False):
        if not os.listdir(root):
            os.rmdir(root)

    note_theme_hashes()
    lock = Path("Cargo.lock")
    lock.write_bytes(rename(lock.read_bytes().decode()).encode())
    # Renaming changes the sort order of `use` lines and of the lock files.
    cargo = shutil.which("cargo") or str(Path.home() / ".cargo/bin/cargo")
    for lock in sorted({Path("."), *(p.parent for d in ("examples", "crates")
                                     for p in Path(d).rglob("Cargo.lock"))}):
        subprocess.run([cargo, "metadata", "--format-version", "1"], check=True, cwd=lock,
                       stdout=subprocess.DEVNULL)
    subprocess.run([cargo, "fmt", "--all"], check=True)


if __name__ == "__main__":
    main()
