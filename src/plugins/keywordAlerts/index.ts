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
    }
});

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

            showNotification({
                title: `${message.author.globalName ?? message.author.username} in ${where}`,
                body: message.content.slice(0, 200),
                icon: UserStore.getUser(message.author.id)?.getAvatarURL?.(undefined, 64),
                onClick: () => NavigationRouter.transitionTo(`/channels/${guildId ?? "@me"}/${message.channel_id}/${message.id}`)
            });
        }
    }
});
