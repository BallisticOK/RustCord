/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { definePluginSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { GuildStore, showToast, UserGuildSettingsStore } from "@webpack/common";

const logger = new Logger("NotificationRules");
const StatusSettings = getUserSettingLazy<string>("status", "status")!;
const { updateGuildNotificationSettings } = findByPropsLazy("updateGuildNotificationSettings");

const QUIET_KEY = "NotificationRules_statusBeforeQuiet";
const MUTED_KEY = "NotificationRules_mutedByUs";

let quietTimer: ReturnType<typeof setInterval> | undefined;
let muting: Promise<void> = Promise.resolve();

const settings = definePluginSettings({
    quietHours: {
        type: OptionType.BOOLEAN,
        description: "Quiet hours: switch to Do Not Disturb between the times below, then switch back",
        default: false,
        onChange: () => checkQuietHours()
    },
    quietStart: {
        type: OptionType.STRING,
        description: "Quiet hours start (24 hour time, like 22:00)",
        default: "22:00",
        onChange: () => checkQuietHours()
    },
    quietEnd: {
        type: OptionType.STRING,
        description: "Quiet hours end (24 hour time, like 08:00)",
        default: "08:00",
        onChange: () => checkQuietHours()
    },
    muteServers: {
        type: OptionType.BOOLEAN,
        description: "Mute every server so only DMs (and the servers listed below) notify you. Turning this off unmutes only the servers it muted",
        default: false,
        onChange: (on: boolean) => { muting = muting.then(() => on ? muteAll() : unmuteOurs()); }
    },
    keepUnmuted: {
        type: OptionType.STRING,
        description: "Server ids to leave unmuted, separated by spaces or commas",
        default: ""
    }
});

const toMinutes = (time: string) => {
    const match = time.trim().match(/^(\d{1,2}):(\d{2})$/);
    return match ? (+match[1] % 24) * 60 + +match[2] : null;
};

function isQuietNow() {
    const start = toMinutes(settings.store.quietStart);
    const end = toMinutes(settings.store.quietEnd);
    if (start == null || end == null || start === end) return false;
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    // Ranges like 22:00-08:00 wrap past midnight
    return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

async function checkQuietHours() {
    const saved = await DataStore.get<string>(QUIET_KEY);
    const shouldBeQuiet = settings.store.quietHours && isQuietNow();

    try {
        if (shouldBeQuiet && !saved) {
            const current = StatusSettings.getSetting();
            if (current === "dnd") return;
            await DataStore.set(QUIET_KEY, current);
            await StatusSettings.updateSetting("dnd");
        } else if (!shouldBeQuiet && saved) {
            await DataStore.del(QUIET_KEY);
            // Leave it alone if the user picked another status during quiet hours
            if (StatusSettings.getSetting() === "dnd") await StatusSettings.updateSetting(saved);
        }
    } catch (e) {
        logger.error("Failed to switch status for quiet hours", e);
    }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function muteAll() {
    const keep = new Set(settings.store.keepUnmuted.split(/[\s,]+/).filter(Boolean));
    const targets = Object.keys(GuildStore.getGuilds()).filter(id => !keep.has(id) && !UserGuildSettingsStore.isMuted(id));
    const already = await DataStore.get<string[]>(MUTED_KEY) ?? [];
    const muted = new Set(already);

    for (const id of targets) {
        try {
            await updateGuildNotificationSettings(id, { muted: true });
            muted.add(id);
            await DataStore.set(MUTED_KEY, [...muted]);
        } catch (e) {
            logger.error(`Failed to mute ${id}`, e);
        }
        // Spread the requests out like a person clicking through servers would
        await sleep(400);
    }
    showToast({ text: `Muted ${targets.length} servers. DMs still notify you.`, variant: "success" });
}

async function unmuteOurs() {
    const ours = await DataStore.get<string[]>(MUTED_KEY) ?? [];
    for (const id of ours) {
        try {
            if (GuildStore.getGuild(id)) await updateGuildNotificationSettings(id, { muted: false });
        } catch (e) {
            logger.error(`Failed to unmute ${id}`, e);
        }
        await sleep(400);
    }
    await DataStore.del(MUTED_KEY);
    showToast({ text: `Unmuted ${ours.length} servers.`, variant: "success" });
}

export default definePlugin({
    name: "NotificationRules",
    description: "Quiet hours that switch you to Do Not Disturb on a schedule, and a one-switch mute for every server except DMs",
    tags: ["Notifications", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    start() {
        // Give Discord time to load your status before comparing it
        setTimeout(checkQuietHours, 15_000);
        quietTimer = setInterval(checkQuietHours, 30_000);
    },

    async stop() {
        clearInterval(quietTimer);
        const saved = await DataStore.get<string>(QUIET_KEY);
        if (saved) {
            await DataStore.del(QUIET_KEY);
            if (StatusSettings.getSetting() === "dnd") await StatusSettings.updateSetting(saved);
        }
    }
});
