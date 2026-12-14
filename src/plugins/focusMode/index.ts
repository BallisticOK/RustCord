/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { Devs } from "@utils/constants";
import { setDynamicStyle } from "@utils/css";
import definePlugin, { OptionType } from "@utils/types";

const StatusSettings = getUserSettingLazy<string>("status", "status")!;

const STYLE_ID = "vc-focus-mode";

let manual: boolean | null = null;
let active = false;
let savedStatus: string | null = null;
let timer: ReturnType<typeof setInterval> | undefined;

const ids = (list: string) => list.split(/[\s,]+/).filter(id => /^\d+$/.test(id));

const settings = definePluginSettings({
    allowedServers: {
        type: OptionType.STRING,
        description: "Server ids that stay visible while focusing, separated by commas. Servers inside folders are hidden with their folder",
        default: "",
        onChange: () => active && applyStyle()
    },
    hideDirectMessages: {
        type: OptionType.BOOLEAN,
        description: "Also hide the direct message list while focusing",
        default: false,
        onChange: () => active && applyStyle()
    },
    setDnd: {
        type: OptionType.BOOLEAN,
        description: "Switch to Do Not Disturb while focusing, which also silences notifications",
        default: true
    },
    scheduleStart: {
        type: OptionType.STRING,
        description: "Start focusing automatically at this time (24h, e.g. 09:00). Leave empty to only use /focus",
        default: ""
    },
    scheduleEnd: {
        type: OptionType.STRING,
        description: "Stop focusing automatically at this time (24h, e.g. 17:00)",
        default: ""
    },
    weekdaysOnly: {
        type: OptionType.BOOLEAN,
        description: "Only apply the schedule Monday to Friday",
        default: true
    }
});

function toMinutes(time: string) {
    const m = time.trim().match(/^(\d{1,2}):(\d{2})$/);
    return m ? +m[1] * 60 + +m[2] : null;
}

function isScheduled() {
    const start = toMinutes(settings.store.scheduleStart);
    const end = toMinutes(settings.store.scheduleEnd);
    if (start == null || end == null) return false;

    const now = new Date();
    if (settings.store.weekdaysOnly && (now.getDay() === 0 || now.getDay() === 6)) return false;

    const minutes = now.getHours() * 60 + now.getMinutes();
    return start <= end
        ? minutes >= start && minutes < end
        : minutes >= start || minutes < end;
}

function applyStyle() {
    const allowed = ids(settings.store.allowedServers)
        .map(id => `:not([data-list-item-id="guildsnav___${id}"])`)
        .join("");

    // Hides each server list item (or whole folder) that contains a server not on the allow list
    let css = `[class*="listItem"]:has([data-list-item-id^="guildsnav___"]${allowed}:not([data-list-item-id="guildsnav___home"])) { display: none !important; }`;
    if (settings.store.hideDirectMessages) {
        css += '[class*="privateChannels"] [role="listitem"]:has(a[href^="/channels/@me/"]) { display: none !important; }';
    }

    setDynamicStyle(STYLE_ID, css);
}

async function setActive(value: boolean) {
    if (value === active) return;
    active = value;

    if (value) {
        applyStyle();
        if (settings.store.setDnd) {
            const status = StatusSettings.getSetting();
            if (status !== "dnd" && status !== "invisible") {
                savedStatus = status;
                await StatusSettings.updateSetting("dnd");
            }
        }
    } else {
        setDynamicStyle(STYLE_ID, null);
        // Only restore if the user hasn't changed their status themselves in the meantime
        if (savedStatus && StatusSettings.getSetting() === "dnd") await StatusSettings.updateSetting(savedStatus);
        savedStatus = null;
    }
}

function tick() {
    setActive(manual ?? isScheduled());
}

export default definePlugin({
    name: "FocusMode",
    description: "Hide distracting servers and go Do Not Disturb, on a schedule or with /focus",
    tags: ["Appearance", "Notifications", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    commands: [{
        name: "focus",
        description: "Turn focus mode on or off, overriding the schedule until you restart Discord",
        inputType: ApplicationCommandInputType.BUILT_IN,
        options: [{
            name: "state",
            description: "on, off, or auto to follow the schedule again",
            type: ApplicationCommandOptionType.STRING,
            required: true,
            choices: [
                { name: "on", displayName: "on", value: "on", label: "on" },
                { name: "off", displayName: "off", value: "off", label: "off" },
                { name: "auto", displayName: "auto", value: "auto", label: "auto" }
            ]
        }],
        execute(args, { channel }) {
            const state = findOption(args, "state", "auto");
            manual = state === "auto" ? null : state === "on";
            tick();
            sendBotMessage(channel.id, { content: `Focus mode is ${active ? "on" : "off"}${manual === null ? " (following your schedule)" : ""}.` });
        }
    }],

    start() {
        tick();
        timer = setInterval(tick, 30e3);
    },

    stop() {
        clearInterval(timer);
        manual = null;
        setActive(false);
    }
});
