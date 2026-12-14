/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import { Message } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, GuildStore, NavigationRouter, RelationshipStore, SelectedChannelStore, UserStore } from "@webpack/common";

interface Rule {
    pattern: RegExp;
    scope?: string;
}

const logger = new Logger("KeywordAlerts");
let rules: Rule[] = [];

// One rule per line: "word", "/regex/flags", optionally followed by "@ <server or channel id>"
function parseRules(text: string) {
    rules = [];
    for (const line of text.split("\n")) {
        const [raw, scope] = line.split(/\s+@\s+/).map(s => s?.trim());
        if (!raw) continue;

        try {
            const regex = raw.match(/^\/(.+)\/([a-z]*)$/);
            const pattern = regex
                ? new RegExp(regex[1], regex[2].replace("g", ""))
                : new RegExp(`\\b${raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
            rules.push({ pattern, scope: scope || undefined });
        } catch (e) {
            logger.warn(`Invalid keyword rule "${line}"`, e);
        }
    }
}

const settings = definePluginSettings({
    keywords: {
        type: OptionType.STRING,
        multiline: true,
        description: "One keyword per line. Use /regex/i for patterns. Add \" @ <server or channel id>\" to a line to only match there",
        default: "",
        onChange: parseRules
    },
    ignoreCurrentChannel: {
        type: OptionType.BOOLEAN,
        description: "Don't alert for messages in the channel you're looking at",
        default: true
    },
    ignoreBots: {
        type: OptionType.BOOLEAN,
        description: "Don't alert for messages sent by bots",
        default: true
    },
    sound: {
        type: OptionType.SELECT,
        description: "Sound to play for an alert",
        options: [
            { label: "None", value: "none" },
            { label: "Chime", value: "chime", default: true },
            { label: "Ping", value: "ping" },
            { label: "Alarm (three beeps)", value: "alarm" }
        ]
    },
    volume: {
        type: OptionType.SLIDER,
        description: "Alert sound volume",
        markers: [0, 25, 50, 75, 100],
        default: 60,
        stickToMarkers: false
    },
    desktopPopup: {
        type: OptionType.BOOLEAN,
        description: "Also show a desktop popup, even while Discord is focused",
        default: false
    }
});

// Notes as [frequency in Hz, start offset in seconds]
const SOUNDS: Record<string, Array<[number, number]>> = {
    chime: [[880, 0], [1318.5, 0.12]],
    ping: [[1568, 0]],
    alarm: [[988, 0], [988, 0.22], [988, 0.44]]
};

let audio: AudioContext | undefined;

function playSound() {
    const notes = SOUNDS[settings.store.sound];
    if (!notes) return;
    audio ??= new AudioContext();
    const volume = settings.store.volume / 100 * 0.3;
    for (const [freq, offset] of notes) {
        const start = audio.currentTime + offset;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(volume, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
        osc.connect(gain).connect(audio.destination);
        osc.start(start);
        osc.stop(start + 0.4);
    }
}

function showDesktopPopup(title: string, body: string, icon: string | undefined, onClick: () => void) {
    if (typeof Notification === "undefined") return;
    const show = () => {
        const n = new Notification(title, { body, icon, silent: true });
        n.onclick = () => {
            window.focus();
            onClick();
        };
    };
    if (Notification.permission === "granted") show();
    else if (Notification.permission !== "denied") Notification.requestPermission().then(p => p === "granted" && show());
}

function findMatch(message: Message, guildId: string | undefined) {
    const { content } = message;
    if (!content) return;

    return rules.find(rule =>
        (!rule.scope || rule.scope === guildId || rule.scope === message.channel_id) && rule.pattern.test(content)
    );
}

export default definePlugin({
    name: "KeywordAlerts",
    description: "Get a notification when a message mentions a word or pattern you care about",
    tags: ["Notifications", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    start() {
        parseRules(settings.store.keywords);
    },

    flux: {
        MESSAGE_CREATE({ message, optimistic }: { message: Message; optimistic: boolean; }) {
            if (optimistic || !rules.length || !message.author) return;
            if (message.author.id === UserStore.getCurrentUser()?.id) return;
            if (settings.store.ignoreBots && message.author.bot) return;
            if (RelationshipStore.isBlocked(message.author.id)) return;
            if (settings.store.ignoreCurrentChannel && message.channel_id === SelectedChannelStore.getChannelId() && document.hasFocus()) return;

            const channel = ChannelStore.getChannel(message.channel_id);
            const guildId = channel?.guild_id ?? undefined;
            const rule = findMatch(message, guildId);
            if (!rule) return;

            const where = guildId
                ? `${GuildStore.getGuild(guildId)?.name ?? "Server"} › #${channel?.name}`
                : "Direct message";

            const title = `${message.author.globalName ?? message.author.username} in ${where}`;
            const body = message.content.slice(0, 200);
            const icon = UserStore.getUser(message.author.id)?.getAvatarURL?.(undefined, 64);
            const open = () => NavigationRouter.transitionTo(`/channels/${guildId ?? "@me"}/${message.channel_id}/${message.id}`);

            showNotification({ title, body, icon, onClick: open });
            if (settings.store.desktopPopup) showDesktopPopup(title, body, icon, open);
            try {
                playSound();
            } catch (e) {
                logger.warn("Couldn't play the alert sound", e);
            }
        }
    }
});
