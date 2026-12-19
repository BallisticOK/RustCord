"""Usage: python rustcord/set-version.py 1.0.7 -- sets the version of every RustCord crate."""
import re
import sys
from pathlib import Path

version = sys.argv[1]
assert re.fullmatch(r"\d+\.\d+\.\d+", version), version
toml = Path("Cargo.toml")
text = toml.read_text(encoding="utf-8")
old = re.search(r'\[workspace\.package\]\s+version = "([^"]+)"', text)[1]
toml.write_bytes(text.replace(f'version = "{old}"', f'version = "{version}"', 1).encode())
total = 0
# The example plugins are workspaces of their own and lock the plugin SDK's version too.
for lock in [Path("Cargo.lock"), *Path("examples").rglob("Cargo.lock"), *Path("crates").rglob("Cargo.lock")]:
    new, n = re.subn(rf'(name = "rustcord-[^"]+"\r?\nversion = "){re.escape(old)}"', rf'\g<1>{version}"',
                     lock.read_bytes().decode())
    lock.write_bytes(new.encode())
    total += n
assert total >= 10, total
print(f"{old} -> {version} ({total} crates)")
