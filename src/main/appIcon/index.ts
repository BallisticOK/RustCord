/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DATA_DIR } from "@main/utils/constants";
import { makeLazy } from "@utils/lazy";
import electron, { app, NativeImage, nativeImage, shell } from "electron";
import appIconPng from "file://../../../browser/icon.png?base64";
import appIcon from "file://icons/app.ico?base64";
import tray from "file://icons/tray.ico?base64";
import trayConnected from "file://icons/tray-connected.ico?base64";
import trayDeafened from "file://icons/tray-deafened.ico?base64";
import trayMuted from "file://icons/tray-muted.ico?base64";
import traySpeaking from "file://icons/tray-speaking.ico?base64";
import trayUnread from "file://icons/tray-unread.ico?base64";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { dirname, join } from "path";

// The installer puts Discord's icon in place of app.ico when RustCord is removed, so keep this path
const ICONS_DIR = join(DATA_DIR, "icons");
const APP_ICON = join(ICONS_DIR, "app.ico");
const DISCORD_DIR = dirname(dirname(process.execPath));

const appIconImage = makeLazy(() => nativeImage.createFromBuffer(Buffer.from(appIcon, "base64")));

// The tray icons have the same names as Discord's own
const ICONS: Record<string, string> = {
    "app": appIcon,
    "tray": tray,
    "tray-connected": trayConnected,
    "tray-deafened": trayDeafened,
    "tray-muted": trayMuted,
    "tray-speaking": traySpeaking,
    "tray-unread": trayUnread
};

// Shortcuts and the tray need real files. A stamp file avoids re-reading every icon on each launch
function saveIcons() {
    mkdirSync(ICONS_DIR, { recursive: true });
    const stampPath = join(ICONS_DIR, ".version");
    const stamp = VERSION;
    try { if (readFileSync(stampPath, "utf-8") === stamp) return; } catch { }

    for (const [name, base64] of Object.entries(ICONS)) {
        writeFileSync(join(ICONS_DIR, `${name}.ico`), Buffer.from(base64, "base64"));
    }
    writeFileSync(stampPath, stamp);
}

function shortcutFolders() {
    const appData = app.getPath("appData");
    const startMenu = join(appData, "Microsoft/Windows/Start Menu/Programs");
    return [
        app.getPath("desktop"),
        startMenu,
        join(startMenu, "Discord Inc"),
        join(appData, "Microsoft/Internet Explorer/Quick Launch/User Pinned/TaskBar")
    ];
}

const isSamePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const isDiscordFile = (path: string) => path.toLowerCase().startsWith(`${DISCORD_DIR.toLowerCase()}\\`);

function updateShortcut(path: string, useRustCordIcon: boolean) {
    const { target, icon } = shell.readShortcutLink(path);
    if (!isDiscordFile(target)) return;

    if (useRustCordIcon) {
        // Leave icons people picked themselves alone
        if (icon && !isDiscordFile(icon)) return;
        shell.writeShortcutLink(path, "update", { target, icon: APP_ICON, iconIndex: 0 });
    } else if (icon && isSamePath(icon, APP_ICON)) {
        const discordIcon = join(DISCORD_DIR, "app.ico");
        shell.writeShortcutLink(path, "update", { target, icon: existsSync(discordIcon) ? discordIcon : target, iconIndex: 0 });
    }
}

function updateShortcuts(useRustCordIcon: boolean) {
    for (const folder of shortcutFolders()) {
        if (!existsSync(folder)) continue;
        for (const file of readdirSync(folder)) {
            if (!file.endsWith(".lnk")) continue;
            try {
                updateShortcut(join(folder, file), useRustCordIcon);
            } catch {
                // Some shortcuts can't be read or changed, such as ones made for all users
            }
        }
    }
}

function getPixels(image: NativeImage) {
    const [scaleFactor] = image.getScaleFactors();
    return image.toBitmap({ scaleFactor }).toString("base64");
}

// Discord gives the tray loaded images without names, so recognise them by comparing them with its own files
const findTrayIcons = makeLazy(() => {
    const icons = new Map<string, string | NativeImage>();

    const coreFile = Object.keys(require.cache).find(file => file.includes("core.asar"));
    if (!coreFile) return icons;

    const platform = process.platform === "win32" ? "win32" : "linux";
    const folder = join(coreFile.slice(0, coreFile.indexOf("core.asar")), `app/images/systemtray/${platform}`);
    if (!existsSync(folder)) return icons;

    for (const file of readdirSync(folder)) {
        const name = file.split(/@|\.png$/)[0];
        if (!(name in ICONS)) continue;

        const pixels = getPixels(nativeImage.createFromBuffer(readFileSync(join(folder, file))));
        // On Windows the tray needs file paths; on Linux it takes NativeImages directly
        if (process.platform === "win32") {
            icons.set(pixels, join(ICONS_DIR, `${name}.ico`));
        } else {
            icons.set(pixels, nativeImage.createFromBuffer(Buffer.from(ICONS[name], "base64")));
        }
    }
    return icons;
});

function toRustCordIcon(image: NativeImage | string): NativeImage | string {
    if (typeof image === "string") return image;
    try {
        return (findTrayIcons().get(getPixels(image)) as NativeImage | string) ?? image;
    } catch (e) {
        console.error("[RustCord] Couldn't change the tray icon", e);
        return image;
    }
}

const Tray = new Proxy(electron.Tray, {
    construct(target, [image, ...rest]: ConstructorParameters<typeof electron.Tray>) {
        const tray = new target(toRustCordIcon(image), ...rest);
        const { setImage } = tray;
        tray.setImage = image => setImage.call(tray, toRustCordIcon(image));
        return tray;
    }
});

function updateLinuxDesktopEntry(useRustCordIcon: boolean) {
    const appsDir = join(homedir(), ".local", "share", "applications");
    const iconsDir = join(homedir(), ".local", "share", "icons");
    const desktopPath = join(appsDir, "discord.desktop");
    const pngPath = join(iconsDir, "rustcord.png");

    if (useRustCordIcon) {
        mkdirSync(iconsDir, { recursive: true });
        const png = Buffer.from(appIconPng, "base64");
        if (!existsSync(pngPath) || !readFileSync(pngPath).equals(png)) writeFileSync(pngPath, png);

        const systemDesktop = "/usr/share/applications/discord.desktop";
        if (!existsSync(systemDesktop)) return;
        const original = readFileSync(systemDesktop, "utf-8");
        const patched = original.replace(/^Icon=.*$/m, `Icon=${pngPath}`);
        if (patched === original) return;
        mkdirSync(appsDir, { recursive: true });
        writeFileSync(desktopPath, patched);
    } else if (existsSync(desktopPath)) {
        // Remove the override so the system .desktop file takes over again
        const { unlinkSync } = require("fs");
        unlinkSync(desktopPath);
    }
}

/** Returns the icon for Discord's windows and its tray class, or nothing to keep Discord's own */
export function setupAppIcon(useRustCordIcon: boolean) {
    if (process.platform === "darwin") return;

    if (process.platform === "win32") {
        try {
            if (useRustCordIcon) saveIcons();
        } catch (e) {
            console.error("[RustCord] Couldn't save the RustCord icons", e);
            return;
        }

        app.whenReady().then(() => {
            updateShortcuts(useRustCordIcon);
            setTimeout(() => updateShortcuts(useRustCordIcon), 30_000);
        });
    }

    if (process.platform === "linux") {
        app.whenReady().then(() => {
            try {
                updateLinuxDesktopEntry(useRustCordIcon);
            } catch (e) {
                console.error("[RustCord] Couldn't update the .desktop entry", e);
            }
        });
    }

    if (useRustCordIcon) {
        const windowIcon = process.platform === "win32" ? APP_ICON : appIconImage();
        return { windowIcon, Tray };
    }
}
