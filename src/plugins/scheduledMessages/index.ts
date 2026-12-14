/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import { Devs } from "@utils/constants";
import { sendMessage } from "@utils/discord";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, UserStore } from "@webpack/common";

interface ScheduledMessage {
    id: string;
    channelId: string;
    content: string;
    sendAt: number;
}

// The queue stays local on purpose: syncing it would make every signed-in device send it
const STORE_KEY = "ScheduledMessages_queue";
const logger = new Logger("ScheduledMessages");

let queue: ScheduledMessage[] = [];
let timer: ReturnType<typeof setInterval> | undefined;

const settings = definePluginSettings({
    maxLateMinutes: {
        type: OptionType.NUMBER,
        description: "Messages that are overdue by more than this many minutes (e.g. because Discord was closed) are discarded instead of sent. You get a notification with their text either way",
        default: 10,
        min: 0
    }
});

const UNITS: Record<string, number> = { s: 1e3, m: 60e3, h: 3600e3, d: 86400e3 };

function parseDelay(input: string) {
    const parts = input.replaceAll(" ", "").toLowerCase().match(/\d+(?:\.\d+)?[smhd]/g);
    if (!parts || parts.join("") !== input.replaceAll(" ", "").toLowerCase()) return null;
    return parts.reduce((ms, part) => ms + parseFloat(part) * UNITS[part.at(-1)!], 0);
}

export function parseTime(input: string) {
    const delay = parseDelay(input);
    if (delay != null) return Date.now() + delay;

    // 24h clock time like 18:30, scheduled for the next time it occurs
    const clock = input.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (clock) {
        const date = new Date();
        date.setHours(+clock[1], +clock[2], 0, 0);
        if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1);
        return date.getTime();
    }

    const absolute = Date.parse(input);
    return Number.isNaN(absolute) ? null : absolute;
}

function save() {
    return DataStore.set(STORE_KEY, queue);
}

function describe(msg: ScheduledMessage) {
    const channel = ChannelStore.getChannel(msg.channelId);
    const where = channel?.name ? `#${channel.name}` : "a DM";
    return `\`${msg.id}\` <t:${Math.floor(msg.sendAt / 1000)}:R> in ${where}: ${msg.content.slice(0, 80)}`;
}

async function flush() {
    // Wait until Discord has connected before sending anything
    if (!UserStore.getCurrentUser()) return;

    const now = Date.now();
    const due = queue.filter(m => m.sendAt <= now);
    if (!due.length) return;

    queue = queue.filter(m => m.sendAt > now);
    await save();

    const maxLate = settings.store.maxLateMinutes * 60e3;
    for (const msg of due) {
        if (now - msg.sendAt > maxLate) {
            showNotification({
                title: "Scheduled message discarded",
                body: `It was due ${Math.round((now - msg.sendAt) / 60e3)} minutes ago: ${msg.content}`,
                permanent: true
            });
            continue;
        }

        try {
            await sendMessage(msg.channelId, { content: msg.content }, false);
        } catch (e) {
            logger.error("Failed to send scheduled message", e);
            showNotification({ title: "Scheduled message failed", body: msg.content, permanent: true });
        }
    }
}

// `when` is anything /sendlater accepts. Returns null if the time can't be read or is in the past
export async function scheduleMessage(channelId: string, content: string, when: string) {
    const sendAt = parseTime(when);
    if (sendAt == null || sendAt <= Date.now()) return null;
    const msg: ScheduledMessage = { id: Math.random().toString(36).slice(2, 7), channelId, content, sendAt };
    queue.push(msg);
    await save();
    return msg;
}

export const listScheduled = () => queue.toSorted((a, b) => a.sendAt - b.sendAt);

export default definePlugin({
    name: "ScheduledMessages",
    description: "Schedule messages to be sent later with /sendlater. Discord must be open when they are due",
    tags: ["Chat", "Commands", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    commands: [
        {
            name: "sendlater",
            description: "Send a message later",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                {
                    name: "when",
                    description: "A delay like 30m or 1h30m, a time like 18:30, or a date",
                    type: ApplicationCommandOptionType.STRING,
                    required: true
                },
                {
                    name: "message",
                    description: "The message to send",
                    type: ApplicationCommandOptionType.STRING,
                    required: true
                }
            ],
            async execute(args, { channel }) {
                const sendAt = parseTime(findOption(args, "when", ""));
                if (sendAt == null || sendAt <= Date.now()) {
                    return sendBotMessage(channel.id, { content: "I couldn't read that time. Try `30m`, `1h30m`, `18:30` or a full date." });
                }

                const msg: ScheduledMessage = {
                    id: Math.random().toString(36).slice(2, 7),
                    channelId: channel.id,
                    content: findOption(args, "message", ""),
                    sendAt
                };
                queue.push(msg);
                await save();

                sendBotMessage(channel.id, { content: `Scheduled ${describe(msg)}` });
            }
        },
        {
            name: "scheduled",
            description: "List or cancel your scheduled messages",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                {
                    name: "cancel",
                    description: "Id of the scheduled message to cancel",
                    type: ApplicationCommandOptionType.STRING,
                    required: false
                }
            ],
            async execute(args, { channel }) {
                const cancelId = findOption<string>(args, "cancel");
                if (cancelId) {
                    const msg = queue.find(m => m.id === cancelId.trim());
                    if (!msg) return sendBotMessage(channel.id, { content: `No scheduled message with id \`${cancelId}\`.` });

                    queue = queue.filter(m => m !== msg);
                    await save();
                    return sendBotMessage(channel.id, { content: `Cancelled ${describe(msg)}` });
                }

                const content = queue.length
                    ? queue.toSorted((a, b) => a.sendAt - b.sendAt).map(describe).join("\n")
                    : "You have no scheduled messages.";
                sendBotMessage(channel.id, { content });
            }
        }
    ],

    async start() {
        queue = await DataStore.get<ScheduledMessage[]>(STORE_KEY) ?? [];
        timer = setInterval(flush, 5000);
    },

    stop() {
        clearInterval(timer);
    }
});
