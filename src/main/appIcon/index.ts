/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DATA_DIR } from "@main/utils/constants";
import { makeLazy } from "@utils/lazy";
import electron, { app, NativeImage, nativeImage, shell } from "electron";
import appIcon from "file://icons/app.ico?base64";
import tray from "file://icons/tray.ico?base64";
import trayConnected from "file://icons/tray-connected.ico?base64";
import trayDeafened from "file://icons/tray-deafened.ico?base64";
import trayMuted from "file://icons/tray-muted.ico?base64";
import traySpeaking from "file://icons/tray-speaking.ico?base64";
import trayUnread from "file://icons/tray-unread.ico?base64";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";

// The installer puts Discord's icon in place of app.ico when RustCord is removed, so keep this path
const ICONS_DIR = join(DATA_DIR, "icons");
const APP_ICON = join(ICONS_DIR, "app.ico");
const DISCORD_DIR = dirname(dirname(process.execPath));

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

// Shortcuts and the tray need real files
function saveIcons() {
    mkdirSync(ICONS_DIR, { recursive: true });
    for (const [name, base64] of Object.entries(ICONS)) {
        const path = join(ICONS_DIR, `${name}.ico`);
        const contents = Buffer.from(base64, "base64");
        if (!existsSync(path) || !readFileSync(path).equals(contents)) writeFileSync(path, contents);
    }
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
    const icons = new Map<string, string>();

    const coreFile = Object.keys(require.cache).find(file => file.includes("core.asar"));
    if (!coreFile) return icons;

    const folder = join(coreFile.slice(0, coreFile.indexOf("core.asar")), "app/images/systemtray/win32");
    for (const file of readdirSync(folder)) {
        // Files for bigger screens are called tray@2x.png
        const name = file.split(/@|\.png$/)[0];
        if (name in ICONS) icons.set(getPixels(nativeImage.createFromBuffer(readFileSync(join(folder, file)))), join(ICONS_DIR, `${name}.ico`));
    }
    return icons;
});

function toRustCordIcon(image: NativeImage | string) {
    if (typeof image === "string") return image;
    try {
        return findTrayIcons().get(getPixels(image)) ?? image;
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

/** Returns the icon for Discord's windows and its tray class, or nothing to keep Discord's own */
export function setupAppIcon(useRustCordIcon: boolean) {
    if (process.platform !== "win32") return;

    try {
        if (useRustCordIcon) saveIcons();
    } catch (e) {
        console.error("[RustCord] Couldn't save the RustCord icons", e);
        return;
    }

    app.whenReady().then(() => {
        updateShortcuts(useRustCordIcon);
        // Discord rewrites its shortcuts while starting if it was just installed or updated
        setTimeout(() => updateShortcuts(useRustCordIcon), 30_000);
    });
    if (useRustCordIcon) return { windowIcon: APP_ICON, Tray };
}
