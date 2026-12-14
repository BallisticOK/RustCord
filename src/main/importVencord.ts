/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { convertVencordSettings } from "@shared/vencordImport";
import { app } from "electron";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

import { SETTINGS_DIR, SETTINGS_FILE, THEMES_DIR } from "./utils/constants";

// Mirrors how Vencord picks its data folder, which sits next to RustCord's
const VENCORD_DATA_DIR = process.env.VENCORD_USER_DATA_DIR ?? (
    process.env.DISCORD_USER_DATA_DIR
        ? join(process.env.DISCORD_USER_DATA_DIR, "..", "VencordData")
        : join(app.getPath("userData"), "..", "Vencord")
);

/** Whether this computer has Vencord settings, i.e. the user used Vencord here */
export const hasVencordData = () => existsSync(join(VENCORD_DATA_DIR, "settings", "settings.json"));

/**
 * On the first launch of RustCord, copies settings, Quick CSS and themes from an existing Vencord install.
 * Vencord's own files are only read, never changed, so both can stay installed side by side.
 */
export function importVencordData() {
    const vencordSettingsDir = join(VENCORD_DATA_DIR, "settings");
    const vencordSettingsFile = join(vencordSettingsDir, "settings.json");

    if (existsSync(SETTINGS_FILE) || !existsSync(vencordSettingsFile)) return;

    try {
        mkdirSync(SETTINGS_DIR, { recursive: true });

        const settings = convertVencordSettings(JSON.parse(readFileSync(vencordSettingsFile, "utf-8")));
        writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 4));

        for (const file of ["quickCss.css", "native-settings.json"]) {
            const from = join(vencordSettingsDir, file);
            if (existsSync(from)) copyFileSync(from, join(SETTINGS_DIR, file));
        }

        const vencordThemes = join(VENCORD_DATA_DIR, "themes");
        if (existsSync(vencordThemes)) cpSync(vencordThemes, THEMES_DIR, { recursive: true, force: false });

        console.log(`[RustCord] Imported settings from Vencord at ${VENCORD_DATA_DIR}`);
    } catch (e) {
        console.error("[RustCord] Failed to import Vencord settings", e);
    }
}
