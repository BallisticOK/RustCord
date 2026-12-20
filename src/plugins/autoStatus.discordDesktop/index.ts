/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { Devs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";
import { UserSettingsProtoStore } from "@webpack/common";

const StatusSettings = getUserSettingLazy<string>("status", "status")!;

let savedStatus: string | null = null;
let lastStatus: string | null = null;
let pollInterval: ReturnType<typeof setInterval> | null = null;

const settings = definePluginSettings({
    idleMinutes: {
        type: OptionType.NUMBER,
        description: "Minutes of inactivity before changing status",
        default: 10,
        min: 1,
        max: 120
    },
    idleStatus: {
        type: OptionType.SELECT,
        description: "Status to set when idle",
        options: [
            { label: "Idle", value: "idle", default: true },
            { label: "Do Not Disturb", value: "dnd" },
            { label: "Invisible", value: "invisible" }
        ]
    },
    restoreOnReturn: {
        type: OptionType.BOOLEAN,
        description: "Restore previous status when you return",
        default: true
    }
});

function handleUserSettingsChange() {
    const status = StatusSettings.getSetting();
    if (status !== lastStatus) {
        lastStatus = status;
        savedStatus = null;
    }
}

async function setStatus(status: string) {
    lastStatus = status;
    await StatusSettings.updateSetting(status);
}

let lastInput = Date.now();

function onUserInput() {
    lastInput = Date.now();
}

export default definePlugin({
    name: "AutoStatus",
    authors: [Devs.BallisticOK],
    description: "Automatically changes your status after a period of keyboard/mouse inactivity",
    tags: ["Activity", "Chat"],
    settings,

    start() {
        lastInput = Date.now();
        lastStatus = StatusSettings.getSetting();
        UserSettingsProtoStore.addChangeListener(handleUserSettingsChange);

        document.addEventListener("mousemove", onUserInput, { passive: true });
        document.addEventListener("keydown", onUserInput, { passive: true });

        pollInterval = setInterval(async () => {
            const idleMs = Date.now() - lastInput;
            const thresholdMs = settings.store.idleMinutes * 60_000;
            const currentStatus = StatusSettings.getSetting();

            if (idleMs >= thresholdMs && !savedStatus && currentStatus !== "invisible") {
                savedStatus = currentStatus;
                if (currentStatus !== settings.store.idleStatus) {
                    await setStatus(settings.store.idleStatus);
                }
            } else if (idleMs < thresholdMs && savedStatus) {
                if (settings.store.restoreOnReturn) {
                    await setStatus(savedStatus);
                }
                savedStatus = null;
            }
        }, 15_000);
    },

    stop() {
        if (pollInterval) {
            clearInterval(pollInterval);
            pollInterval = null;
        }
        document.removeEventListener("mousemove", onUserInput);
        document.removeEventListener("keydown", onUserInput);
        UserSettingsProtoStore.removeChangeListener(handleUserSettingsChange);

        if (savedStatus && settings.store.restoreOnReturn) {
            setStatus(savedStatus);
            savedStatus = null;
        }
    }
});
