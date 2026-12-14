/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Rules for carrying a Vencord install's settings and plugin data over to RustCord on first launch.
// Shared by the desktop main process, the browser extension and the renderer DataStore.

/** Plugins that were renamed in RustCord, old name to new name */
const PLUGIN_RENAMES: Record<string, string> = {
    VencordToolbox: "RustCordToolbox"
};

/** Converts a Vencord settings object into RustCord's format */
export function convertVencordSettings(settings: any) {
    if (!settings || typeof settings !== "object") return {};

    const plugins = settings.plugins ?? {};
    for (const [oldName, newName] of Object.entries(PLUGIN_RENAMES)) {
        if (oldName in plugins && !(newName in plugins)) {
            plugins[newName] = plugins[oldName];
            delete plugins[oldName];
        }
    }

    // Vencord's cloud login only works with Vencord's server, so start RustCord's cloud settings fresh
    delete settings.cloud;

    return settings;
}

// Cloud login state for Vencord's server, meaningless for RustCord's
const SKIPPED_DATASTORE_KEYS = new Set(["Vencord_cloudSecret", "Vencord_cloudSyncDirection", "Vencord_settingsDirty"]);

/** Maps a Vencord DataStore key to its RustCord name, or null if it shouldn't be imported */
export function convertVencordDataStoreKey(key: IDBValidKey): IDBValidKey | null {
    if (typeof key !== "string") return key;
    if (SKIPPED_DATASTORE_KEYS.has(key)) return null;
    return key.replace(/^Vencord/, "RustCord");
}

/** IndexedDB databases to copy, Vencord name to RustCord name, with their object store names */
export const VENCORD_DATABASES = [
    { from: "VencordData", fromStore: "VencordStore", to: "RustCordData", toStore: "RustCordStore" },
    { from: "VencordEditUsers", fromStore: "images", to: "RustCordEditUsers", toStore: "images" }
] as const;
