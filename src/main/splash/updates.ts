/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { RendererSettings } from "@main/settings";
import { downloadUpdate, installUpdate } from "@main/updater/http";
import { app, BrowserWindow } from "electron";

import { setSplashStatus } from ".";

// Stops a restart loop if the new version still looks outdated after an update
const JUST_UPDATED_FLAG = "--rustcord-just-updated";

let pendingUpdate: ReturnType<typeof downloadUpdate> | undefined;

/** Looks for a new RustCord and downloads it while Discord does the same for itself */
export function checkForUpdates(splash: BrowserWindow) {
    if (!IS_STANDALONE || IS_UPDATER_DISABLED) return;
    if (RendererSettings.store.autoUpdate === false || process.argv.includes(JUST_UPDATED_FLAG)) return;

    setSplashStatus(splash, "Checking for RustCord updates…");
    pendingUpdate = downloadUpdate(() => setSplashStatus(splash, "Updating RustCord…"))
        .catch(e => {
            // RustCord checks again once Discord is open
            console.error("[RustCord] Couldn't update on the splash screen", e);
            return null;
        })
        .then(update => {
            if (!update) setSplashStatus(splash, null);
            return update;
        });
}

/**
 * Discord opens its main window, hidden behind the splash screen, once its own update is finished.
 * Restarting any earlier could break that update.
 */
export function installBeforeLoading(mainWindow: BrowserWindow) {
    if (!pendingUpdate) return;

    const updating = pendingUpdate;
    pendingUpdate = undefined;

    const { loadURL } = mainWindow;
    mainWindow.loadURL = async (...args) => {
        mainWindow.loadURL = loadURL;

        const update = await updating;
        if (update) {
            try {
                await installUpdate(update);
                app.relaunch({ args: [...process.argv.slice(1), JUST_UPDATED_FLAG] });
                app.exit();
                return;
            } catch (e) {
                console.error("[RustCord] Couldn't install the update", e);
            }
        }

        if (!mainWindow.isDestroyed()) await mainWindow.loadURL(...args);
    };
}
