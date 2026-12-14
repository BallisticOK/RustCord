/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { parseTime } from "@plugins/scheduledMessages";
import { Message } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { Alerts, ChannelStore, GuildStore, Menu, NavigationRouter, showToast, TextInput, UserStore, useState } from "@webpack/common";

interface Reminder {
    id: string;
    messageId: string;
    channelId: string;
    guildId?: string;
    author: string;
    preview: string;
    remindAt: number;
}

const STORE_KEY = "MessageReminders_list";

let reminders: Reminder[] = [];
let timer: ReturnType<typeof setInterval> | undefined;

const save = () => DataStore.set(STORE_KEY, reminders);

function jumpTo(r: Reminder) {
    NavigationRouter.transitionTo(`/channels/${r.guildId ?? "@me"}/${r.channelId}/${r.messageId}`);
}

function placeOf(r: Reminder) {
    const channel = ChannelStore.getChannel(r.channelId);
    if (!r.guildId) return "a DM";
    return `#${channel?.name ?? "channel"} in ${GuildStore.getGuild(r.guildId)?.name ?? "a server"}`;
}

const formatWhen = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });

async function addReminder(message: Message, remindAt: number) {
    const channel = ChannelStore.getChannel(message.channel_id);
    const reminder: Reminder = {
        id: Math.random().toString(36).slice(2, 7),
        messageId: message.id,
        channelId: message.channel_id,
        guildId: channel?.guild_id ?? undefined,
        author: message.author.globalName ?? message.author.username,
        preview: message.content?.slice(0, 120) || (message.attachments.length ? "[attachment]" : "[embed]"),
        remindAt
    };
    reminders.push(reminder);
    await save();
    showToast({ text: `I'll remind you ${formatWhen(remindAt)}`, variant: "success" });
}

async function fireDue() {
    // Wait until Discord has connected, so the notification can open the message
    if (!UserStore.getCurrentUser()) return;

    const now = Date.now();
    const due = reminders.filter(r => r.remindAt <= now);
    if (!due.length) return;

    reminders = reminders.filter(r => r.remindAt > now);
    await save();

    for (const r of due) {
        const late = now - r.remindAt > 5 * 60_000;
        showNotification({
            title: late ? `Reminder (from ${formatWhen(r.remindAt)})` : "Reminder",
            body: `${r.author} in ${placeOf(r)}: ${r.preview}`,
            permanent: true,
            onClick: () => jumpTo(r)
        });
    }
}

function tomorrowAt(hour: number) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
}

function CustomTimeBody({ onChange }: { onChange(value: string): void; }) {
    const [value, setValue] = useState("");
    return (
        <TextInput
            autoFocus
            placeholder="30m, 1h30m, 18:30 or a date"
            value={value}
            onChange={(v: string) => {
                setValue(v);
                onChange(v);
            }}
        />
    );
}

function askCustomTime(message: Message) {
    let input = "";
    Alerts.show({
        title: "Remind me...",
        body: <CustomTimeBody onChange={v => input = v} />,
        confirmText: "Remind me",
        cancelText: "Cancel",
        onConfirm: () => {
            const at = parseTime(input);
            if (at == null || at <= Date.now()) {
                showToast({ text: "I couldn't read that time. Try 30m, 1h30m, 18:30 or a date.", variant: "critical" });
                return;
            }
            addReminder(message, at);
        }
    });
}

const PRESETS: Array<[string, () => number]> = [
    ["In 20 minutes", () => Date.now() + 20 * 60_000],
    ["In 1 hour", () => Date.now() + 60 * 60_000],
    ["In 2 hours", () => Date.now() + 2 * 60 * 60_000],
    ["In 4 hours", () => Date.now() + 4 * 60 * 60_000],
    ["Tomorrow morning (9:00)", () => tomorrowAt(9)]
];

const messageMenuPatch: NavContextMenuPatchCallback = (children, { message }: { message?: Message; }) => {
    if (!message) return;
    children.push(
        <Menu.MenuItem id="rc-remind-me" label="Remind me">
            {PRESETS.map(([label, at]) => (
                <Menu.MenuItem key={label} id={`rc-remind-${label}`} label={label} action={() => addReminder(message, at())} />
            ))}
            <Menu.MenuSeparator />
            <Menu.MenuItem id="rc-remind-custom" label="Pick a time..." action={() => askCustomTime(message)} />
        </Menu.MenuItem>
    );
};

export default definePlugin({
    name: "MessageReminders",
    description: "Right-click a message and choose Remind me to get a notification about it later. Discord must be open; missed reminders show up when it starts",
    tags: ["Notifications", "Organisation", "Utility"],
    authors: [Devs.BallisticOK],

    contextMenus: {
        message: messageMenuPatch
    },

    commands: [{
        name: "reminders",
        description: "List or cancel your message reminders",
        inputType: ApplicationCommandInputType.BUILT_IN,
        options: [{
            name: "cancel",
            description: "Id of the reminder to cancel",
            type: ApplicationCommandOptionType.STRING,
            required: false
        }],
        async execute(args, { channel }) {
            const cancelId = findOption<string>(args, "cancel")?.trim();
            if (cancelId) {
                const r = reminders.find(r => r.id === cancelId);
                if (!r) return sendBotMessage(channel.id, { content: `No reminder with id \`${cancelId}\`.` });
                reminders = reminders.filter(x => x !== r);
                await save();
                return sendBotMessage(channel.id, { content: `Cancelled the reminder about ${r.author}'s message.` });
            }

            const content = reminders.length
                ? reminders.toSorted((a, b) => a.remindAt - b.remindAt)
                    .map(r => `\`${r.id}\` <t:${Math.floor(r.remindAt / 1000)}:R> · ${r.author} in ${placeOf(r)}: ${r.preview.slice(0, 60)}`)
                    .join("\n")
                : "You have no reminders. Right-click a message and choose Remind me.";
            sendBotMessage(channel.id, { content });
        }
    }],

    async start() {
        reminders = await DataStore.get<Reminder[]>(STORE_KEY) ?? [];
        timer = setInterval(fireDue, 15_000);
    },

    stop() {
        clearInterval(timer);
    }
});
