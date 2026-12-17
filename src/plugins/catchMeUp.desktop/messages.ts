/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Message } from "@rustcord/discord-types";
import { getEmbedText } from "@utils/text";
import { ChannelStore, Constants, GuildMemberStore, GuildRoleStore, ReadStateStore, RelationshipStore, RestAPI, SnowflakeUtils } from "@webpack/common";

import type { Line } from "./transcript";

const PAGE_SIZE = 100;
const MAX_EMBED_CHARS = 600;
// Normal messages, replies, and slash command and context menu answers
const READABLE_TYPES = [0, 19, 20, 23];

/** Last message read before the current visit, since opening a channel marks it as read */
const readBeforeVisit = new Map<string, string>();

function lastReadId(channelId: string) {
    const oldestUnread = ReadStateStore.getOldestUnreadMessageId(channelId);
    if (oldestUnread) return String(BigInt(oldestUnread) - 1n);
    return ReadStateStore.hasUnread(channelId) ? ReadStateStore.ackMessageId(channelId) : null;
}

export function rememberLastRead(channelId: string | null | undefined) {
    if (!channelId) return;
    const id = lastReadId(channelId);
    if (id) readBeforeVisit.set(channelId, id);
    else readBeforeVisit.delete(channelId);
}

export const forgetLastRead = () => readBeforeVisit.clear();

export const getUnreadStart = (channelId: string) => readBeforeVisit.get(channelId) ?? lastReadId(channelId);

/** Newest messages of a channel, oldest first. Stops at `after`, or at `limit` messages. */
export async function fetchMessages(channelId: string, after: string | null, limit: number) {
    const messages: any[] = [];

    // One extra message tells whether there were more than the limit
    while (messages.length <= limit) {
        const size = Math.min(PAGE_SIZE, limit + 1 - messages.length);
        const { body } = await RestAPI.get({
            url: Constants.Endpoints.MESSAGES(channelId),
            query: { limit: size, ...(messages.length && { before: messages.at(-1).id }) },
            retries: 2
        });
        const wanted = after ? body.filter((m: any) => SnowflakeUtils.compare(m.id, after) > 0) : body;
        messages.push(...wanted);
        if (wanted.length < size) break;
    }

    return { messages: messages.slice(0, limit).reverse(), hasMore: messages.length > limit };
}

function nameOf(user: any, guildId: string | null) {
    return (guildId && GuildMemberStore.getNick(guildId, user.id))
        || RelationshipStore.getNickname(user.id)
        || user.global_name
        || user.username;
}

function readableContent(message: any, guildId: string | null) {
    const text = message.content
        .replace(/<@!?(\d+)>/g, (raw: string, id: string) => {
            const user = message.mentions?.find((u: any) => u.id === id);
            return user ? `@${nameOf(user, guildId)}` : raw;
        })
        .replace(/<@&(\d+)>/g, (_: string, id: string) => `@${guildId && GuildRoleStore.getRole(guildId, id)?.name || "role"}`)
        .replace(/<#(\d+)>/g, (_: string, id: string) => `#${ChannelStore.getChannel(id)?.name ?? "channel"}`)
        .replace(/<a?(:\w+:)\d+>/g, "$1");

    const extras = [
        ...(message.attachments ?? []).map((a: any) => `[file: ${a.filename}]`),
        ...(message.sticker_items ?? []).map((s: any) => `[sticker: ${s.name}]`),
        ...(message.embeds ?? []).map((e: any) => getEmbedText(e).join("; ").slice(0, MAX_EMBED_CHARS)).filter(Boolean).map((e: string) => `[embed: ${e}]`),
        ...(message.message_snapshots ?? []).map((s: any) => `[forwarded: ${s.message?.content || "a message"}]`),
        ...(message.poll ? [`[poll: ${message.poll.question?.text}]`] : [])
    ];

    return [text, ...extras].filter(Boolean).join(" ");
}

export function toLines(messages: any[], guildId: string | null): Line[] {
    return messages
        .filter((m: Message) => READABLE_TYPES.includes(m.type) && !RelationshipStore.isBlockedOrIgnored(m.author.id))
        .map(m => {
            const replyTo = m.referenced_message?.author;
            const content = readableContent(m, guildId);
            return {
                time: new Date(m.timestamp).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }),
                author: nameOf(m.author, guildId) + (replyTo ? ` (replying to ${nameOf(replyTo, guildId)})` : ""),
                content
            };
        })
        .filter(l => l.content);
}
