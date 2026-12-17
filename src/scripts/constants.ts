export const REPO = "BallisticOK/RustCord";
export const GITHUB_URL = `https://github.com/${REPO}`;
export const SOURCE_CODE = `${GITHUB_URL}/tree/website`;
export const CLOUD_SOURCE_CODE_URL = `${GITHUB_URL}/tree/cloud`;
export const CLOUD_URL = import.meta.env.PUBLIC_CLOUD_URL || "https://cloud.rustcord.site";
export const DISCORD_INVITE = "https://discord.gg/XWh8M3VHC2";
export const ISSUES_URL = `${GITHUB_URL}/issues`;
export const MIRROR_URL = "https://git.0x00sec.xyz/0x00sec/RustCord";

export const DOWNLOAD_BASE = `${GITHUB_URL}/releases/latest/download/`;
export const DownloadFileNames = {
    linux: "RustCordInstaller-linux",
    linuxCli: "RustCordInstallerCli-linux",
    windows: "RustCordInstaller.exe",
    windowsCli: "RustCordInstallerCli.exe",
    macOS: "RustCordInstaller.dmg"
};

export const DEVBUILD_BASE = `${GITHUB_URL}/releases/download/devbuild/`;
export const PLUGINS_JSON_URL = `${DEVBUILD_BASE}plugins.json`;
export const PLUGIN_READMES_JSON_URL = `${DEVBUILD_BASE}plugin-readmes.json`;

export const CHROME_EXTENSION_URL = `${DEVBUILD_BASE}extension-chrome.zip`;
export const FIREFOX_EXTENSION_URL = `${DEVBUILD_BASE}extension-firefox.zip`;
export const USERSCRIPT_URL = `${DEVBUILD_BASE}RustCord.user.js`;

export const IS_SERVER = import.meta.env.SSR;
