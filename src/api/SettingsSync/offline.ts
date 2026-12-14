/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { PlainSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import { chooseFile, saveFile } from "@utils/web";
import { moment, showToast } from "@webpack/common";

const toastSuccess = () =>
    showToast({ text: "Settings successfully imported. Restart to apply changes!", variant: "success" });

const toastFailure = (err: any) =>
    showToast({ text: `Failed to import settings: ${String(err)}`, variant: "critical" });

const logger = new Logger("SettingsSync:Offline", "#39b7e0");

function isSafeObject(obj: any) {
    if (obj == null || typeof obj !== "object") return true;

    for (const key in obj) {
        if (["__proto__", "constructor", "prototype"].includes(key)) {
            return false;
        }
        if (!isSafeObject(obj[key])) {
            return false;
        }
    }

    return true;
}

export async function importSettings(data: string) {
    try {
        var parsed = JSON.parse(data);
    } catch (err) {
        console.log(data);
        throw new Error("Failed to parse JSON: " + String(err));
    }

    if (!isSafeObject(parsed))
        throw new Error("Unsafe Settings");

    if ("settings" in parsed && "quickCss" in parsed) {
        Object.assign(PlainSettings, parsed.settings);
        await RustCordNative.settings.set(parsed.settings);
        await RustCordNative.quickCss.set(parsed.quickCss);
    } else
        throw new Error("Invalid Settings. Is this even a RustCord Settings file?");

    // Full backups also carry themes and plugin data
    if (parsed.themes && typeof parsed.themes === "object") {
        for (const [fileName, css] of Object.entries(parsed.themes)) {
            if (typeof css !== "string") continue;
            try {
                await RustCordNative.themes.uploadTheme(fileName, css);
            } catch (e) {
                logger.warn(`Skipped theme ${fileName}`, e);
            }
        }
    }
    if (parsed.pluginData && typeof parsed.pluginData === "object") {
        const entries = Object.entries(parsed.pluginData).filter(([key]) => !PRIVATE_KEYS.includes(key));
        await DataStore.setMany(entries as [string, unknown][]);
    }
}

// Login secrets stay on the device they were made on
const PRIVATE_KEYS = ["RustCord_cloudSecret", "DiscordMCP_token"];

async function exportPluginData() {
    const data: Record<string, unknown> = {};
    for (const [key, value] of await DataStore.entries()) {
        if (typeof key !== "string" || PRIVATE_KEYS.includes(key)) continue;
        // Plugin data can hold binary values that don't survive JSON; leave those out
        try {
            if (JSON.stringify(value) !== undefined) data[key] = value;
        } catch { }
    }
    return data;
}

async function exportThemes() {
    const themes: Record<string, string> = {};
    for (const { fileName } of await RustCordNative.themes.getThemesList()) {
        const css = await RustCordNative.themes.getThemeData(fileName);
        if (css != null) themes[fileName] = css;
    }
    return themes;
}

/** Exports settings and Quick CSS. With `full`, also themes and plugin data (everything except login secrets) */
export async function exportSettings({ minify, full }: { minify?: boolean; full?: boolean; } = {}) {
    const settings = RustCordNative.settings.get();
    const quickCss = await RustCordNative.quickCss.get();
    const extra = full ? { themes: await exportThemes(), pluginData: await exportPluginData() } : {};
    return JSON.stringify({ settings, quickCss, ...extra }, null, minify ? undefined : 4);
}

export async function downloadSettingsBackup({ full }: { full?: boolean; } = {}) {
    const filename = `rustcord-${full ? "full" : "settings"}-backup-${moment().format("YYYY-MM-DD")}.json`;
    const backup = await exportSettings({ full });
    const data = new TextEncoder().encode(backup);

    if (IS_DISCORD_DESKTOP) {
        DiscordNative.fileManager.saveWithDialog(data, filename);
    } else {
        saveFile(new File([data], filename, { type: "application/json" }));
    }
}

export async function uploadSettingsBackup(showToast = true): Promise<void> {
    if (IS_DISCORD_DESKTOP) {
        const [file] = await DiscordNative.fileManager.openFiles({
            filters: [
                { name: "RustCord Settings Backup", extensions: ["json"] },
                { name: "all", extensions: ["*"] }
            ]
        });

        if (file) {
            try {
                await importSettings(new TextDecoder().decode(file.data));
                if (showToast) toastSuccess();
            } catch (err) {
                logger.error(err);
                if (showToast) toastFailure(err);
            }
        }
    } else {
        const file = await chooseFile("application/json");
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            try {
                await importSettings(reader.result as string);
                if (showToast) toastSuccess();
            } catch (err) {
                logger.error(err);
                if (showToast) toastFailure(err);
            }
        };
        reader.readAsText(file);
    }
}
