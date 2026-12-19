/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 BallisticOK and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { isPluginEnabled } from "@api/PluginManager";
import { definePluginSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { Button } from "@components/Button";
import { CodeBlock } from "@components/CodeBlock";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { listBookmarks, saveBookmark } from "@plugins/bookmarks";
import { listScheduled, scheduleMessage } from "@plugins/scheduledMessages";
import { Devs } from "@utils/constants";
import { copyWithToast, insertTextIntoChatInputBox, openInviteModal, sendMessage } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { classes } from "@utils/misc";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import {
    Alerts, ChannelStore, Constants, GuildChannelStore, GuildMemberStore, GuildRoleStore, GuildStore, NavigationRouter, PermissionsBits,
    PermissionStore, PresenceStore, ReadStateStore, RelationshipStore, RestAPI, SelectedChannelStore, showToast, SortedGuildStore,
    useEffect, UserStore, UserUtils, useState
} from "@webpack/common";
import type { ReactNode } from "react";

import type { McpTool } from "./native";

const Native = RustCordNative.pluginHelpers.DiscordMCP as PluginNative<typeof import("./native")>;
const logger = new Logger("DiscordMCP");
const TOKEN_KEY = "DiscordMCP_token";
const SEND_LIMIT = 10;
// Risk mode skips approval, so keep a limit that still stops a runaway AI from spamming
const RISK_SEND_LIMIT = 20;
const SEND_WINDOW_MS = 60_000;
const APPROVAL_TIMEOUT_MS = 120_000;

let token = "";
let lastClientName = "An AI app";

const CONNECT_POPUP_COOLDOWN_MS = 5 * 60 * 1000;
const lastConnectPopup = new Map<string, number>();

function shouldShowConnectPopup(name: string) {
    if (!settings.store.connectPopup) return false;
    const quiet = settings.store.quietClients.split(",").map(n => n.trim().toLowerCase()).filter(Boolean);
    if (quiet.includes(name.toLowerCase())) return false;

    const now = Date.now();
    const last = lastConnectPopup.get(name);
    if (last && now - last < CONNECT_POPUP_COOLDOWN_MS) return false;
    lastConnectPopup.set(name, now);
    return true;
}
let status: { running: boolean; error?: string; } = { running: false };
const statusListeners = new Set<() => void>();
const recentSends: number[] = [];

const StatusSetting = getUserSettingLazy<string>("status", "status")!;
const CustomStatusSetting = getUserSettingLazy<any>("status", "customStatus")!;

function setStatus(next: typeof status) {
    status = next;
    statusListeners.forEach(l => l());
}

function newToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

const settings = definePluginSettings({
    port: {
        type: OptionType.NUMBER,
        description: "Port the MCP server listens on (127.0.0.1 only)",
        default: 47823,
        onChange: () => restart()
    },
    allowedHosts: {
        type: OptionType.STRING,
        description: "Extra Host values allowed through a reverse proxy you control, separated by commas, e.g. my-pc.my-tailnet.ts.net:47824 for Tailscale Serve. Leave empty for local apps only. The token is still required",
        default: "",
        onChange: () => restart()
    },
    allowSending: {
        type: OptionType.BOOLEAN,
        description: "Let AI apps take actions: send, schedule, upload, react, edit or delete your messages, change your status. You approve each one unless risk mode is on",
        default: true,
        onChange: () => restart()
    },
    riskMode: {
        type: OptionType.BOOLEAN,
        description: "Risk mode: AI apps take those actions without asking you first. Higher chance of your account getting flagged",
        default: false,
        onChange: (on: boolean) => on ? confirmRiskMode() : restart()
    },
    connectPopup: {
        type: OptionType.BOOLEAN,
        description: "Show a popup when an AI app connects (at most once every 5 minutes per app)",
        default: true
    },
    quietClients: {
        type: OptionType.STRING,
        description: "Never show the connect popup for these apps. Their names, separated by commas",
        default: "",
        disabled: () => !settings.store.connectPopup
    },
    quietActions: {
        type: OptionType.STRING,
        description: "Risk mode: don't show action popups for these apps/tools. Entries like discord-status-changer:set_status (one tool) or discord-status-changer:* (every tool from that app), separated by commas. Sending, deleting, uploading, moderation and friend requests always show a popup. Actions are still written to the action log below",
        default: "",
        disabled: () => !settings.store.riskMode
    },
    allowHighRisk: {
        type: OptionType.BOOLEAN,
        description: "Extra-risky actions: start new DMs, send friend requests, leave servers, and time out, kick or ban members. These always ask you first, even in risk mode",
        default: false,
        onChange: () => restart()
    },
    setup: {
        type: OptionType.COMPONENT,
        component: SetupPanel
    },
    actionLog: {
        type: OptionType.COMPONENT,
        component: ActionLogPanel
    }
});

// ---------- tools ----------

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });
const READ = { readOnlyHint: true };

const READ_TOOLS: McpTool[] = [
    { name: "whoami", title: "Who am I", description: "The Discord account RustCord is logged into.", inputSchema: obj({}), annotations: READ },
    { name: "current_channel", title: "Current channel", description: "The channel the user currently has open in Discord.", inputSchema: obj({}), annotations: READ },
    { name: "list_servers", title: "List servers", description: "All servers (guilds) the user is in, in their sidebar order.", inputSchema: obj({}), annotations: READ },
    {
        name: "list_channels", title: "List channels", description: "Text channels in a server that the user can see.",
        inputSchema: obj({ server_id: str("Server id from list_servers") }, ["server_id"]), annotations: READ
    },
    {
        name: "list_dms", title: "List DMs", description: "The user's direct messages and group DMs, most recent first.",
        inputSchema: obj({ limit: num("Max results (default 30)") }), annotations: READ
    },
    {
        name: "read_messages", title: "Read messages",
        description: "Recent messages in a channel, thread, forum post or DM, oldest first.",
        inputSchema: obj({
            channel_id: str("Channel, thread or DM id"),
            limit: num("How many messages, 1-100 (default 25)"),
            before: str("Only messages before this message id, for paging back"),
            after: str("Only messages after this message id")
        }, ["channel_id"]),
        annotations: READ
    },
    {
        name: "get_message", title: "Get message",
        description: "One message in full: attachments (with their index for view_image), embeds and reactions.",
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Message id") }, ["channel_id", "message_id"]), annotations: READ
    },
    {
        name: "view_image", title: "View image",
        description: "Look at an image attached to a message.",
        inputSchema: obj({
            channel_id: str("Channel id"),
            message_id: str("Message id"),
            index: num("Which attachment, starting at 0 (default 0)")
        }, ["channel_id", "message_id"]),
        annotations: READ
    },
    {
        name: "search_messages", title: "Search messages", description: "Search a server or a DM for messages containing some text.",
        inputSchema: obj({ query: str("Text to search for"), server_id: str("Server to search in"), channel_id: str("Or: a DM / channel id to search in") }, ["query"]),
        annotations: READ
    },
    {
        name: "list_threads", title: "List threads", description: "Active threads in a text channel, or posts in a forum channel, newest activity first.",
        inputSchema: obj({ channel_id: str("Text or forum channel id"), archived: { type: "boolean", description: "List archived ones instead" } }, ["channel_id"]),
        annotations: READ
    },
    {
        name: "get_pins", title: "Pinned messages", description: "Pinned messages in a channel.",
        inputSchema: obj({ channel_id: str("Channel id") }, ["channel_id"]), annotations: READ
    },
    {
        name: "list_members", title: "List members",
        description: "Members of a server that Discord has loaded (large servers only load some), with their roles and online status.",
        inputSchema: obj({ server_id: str("Server id"), query: str("Only names containing this"), limit: num("Max results (default 50)") }, ["server_id"]),
        annotations: READ
    },
    {
        name: "list_roles", title: "List roles", description: "The roles in a server, highest first.",
        inputSchema: obj({ server_id: str("Server id") }, ["server_id"]), annotations: READ
    },
    {
        name: "get_unread", title: "Unread", description: "Channels and DMs with unread messages or mentions, most mentions first. Good for 'what did I miss?'.",
        inputSchema: obj({ limit: num("Max results (default 30)") }), annotations: READ
    },
    {
        name: "get_mentions", title: "Recent mentions", description: "Recent messages that mention the user, newest first.",
        inputSchema: obj({ limit: num("1-50 (default 25)") }), annotations: READ
    },
    {
        name: "get_user", title: "Get user", description: "Basic info about a Discord user, including their online status.",
        inputSchema: obj({ user_id: str("User id") }, ["user_id"]), annotations: READ
    },
    { name: "list_bookmarks", title: "List bookmarks", description: "Messages the user saved with the Bookmarks plugin.", inputSchema: obj({}), annotations: READ },
    { name: "list_scheduled", title: "List scheduled", description: "Messages waiting in the ScheduledMessages queue.", inputSchema: obj({}), annotations: READ }
];

// These only change what the user sees on their own screen, so they never need approval
const LOCAL_TOOLS: McpTool[] = [
    {
        name: "open_channel", title: "Open channel", description: "Show a channel, DM or a specific message in the user's Discord window.",
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Optional message to jump to") }, ["channel_id"])
    },
    {
        name: "draft_message", title: "Draft message",
        description: "Open a channel and type text into the user's message box without sending it, so they can edit and send it themselves.",
        inputSchema: obj({ channel_id: str("Channel id"), content: str("Text to put in the message box") }, ["channel_id", "content"])
    },
    {
        name: "bookmark_message", title: "Bookmark message", description: "Save a message to the user's Bookmarks.",
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Message id"), folder: str("Folder name (default Saved)") }, ["channel_id", "message_id"])
    },
    {
        name: "open_invite", title: "Open invite",
        description: "Show a server invite in Discord. The user decides whether to join; nothing happens unless they click Join.",
        inputSchema: obj({ invite: str("Invite code or discord.gg link") }, ["invite"])
    }
];

const approvalNote = () => settings.store.riskMode
    ? "Happens straight away without asking the user (risk mode), so only do what they asked for."
    : "The user sees an approval prompt in Discord and it only happens if they approve.";

const actionTools = (): McpTool[] => [
    {
        name: "send_message", title: "Send message", description: `Send a message as the user, optionally as a reply. ${approvalNote()}`,
        inputSchema: obj({ channel_id: str("Channel, thread or DM id"), content: str("Message text, up to 2000 characters"), reply_to_message_id: str("Optional message id to reply to") }, ["channel_id", "content"]),
        annotations: { openWorldHint: true }
    },
    {
        name: "schedule_message", title: "Schedule message",
        description: `Queue a message to send later with the ScheduledMessages plugin. Discord must be open when it's due. ${approvalNote()}`,
        inputSchema: obj({ channel_id: str("Channel id"), content: str("Message text"), when: str("A delay like 30m or 1h30m, a time like 18:30, or an ISO date") }, ["channel_id", "content", "when"]),
        annotations: { openWorldHint: true }
    },
    {
        name: "upload_file", title: "Upload file", description: `Send a file (up to 8MB) with an optional message. ${approvalNote()}`,
        inputSchema: obj({
            channel_id: str("Channel id"),
            filename: str("File name including extension, e.g. notes.txt"),
            data_base64: str("The file's contents, base64 encoded"),
            content: str("Optional message text")
        }, ["channel_id", "filename", "data_base64"]),
        annotations: { openWorldHint: true }
    },
    {
        name: "add_reaction", title: "Add reaction", description: `React to a message. ${approvalNote()}`,
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Message id"), emoji: str("A unicode emoji like 👍, or a custom one as name:id") }, ["channel_id", "message_id", "emoji"]),
        annotations: { openWorldHint: true }
    },
    {
        name: "remove_reaction", title: "Remove reaction", description: `Remove the user's own reaction from a message. ${approvalNote()}`,
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Message id"), emoji: str("The emoji to remove") }, ["channel_id", "message_id", "emoji"])
    },
    {
        name: "edit_message", title: "Edit message", description: `Edit one of the user's own messages. ${approvalNote()}`,
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Message id"), content: str("New text") }, ["channel_id", "message_id", "content"]),
        annotations: { openWorldHint: true }
    },
    {
        name: "delete_message", title: "Delete message", description: `Delete one of the user's own messages. ${approvalNote()}`,
        inputSchema: obj({ channel_id: str("Channel id"), message_id: str("Message id") }, ["channel_id", "message_id"]),
        annotations: { destructiveHint: true }
    },
    {
        name: "set_status", title: "Set status", description: `Change the user's online status and/or custom status. ${approvalNote()}`,
        inputSchema: obj({
            status: { type: "string", enum: ["online", "idle", "dnd", "invisible"], description: "Online status" },
            custom_text: str("Custom status text. An empty string clears it"),
            emoji: str("Optional emoji shown with the custom status, as a single Unicode emoji such as 🎮"),
            clear_after_minutes: num("Optional: clear the custom status after this many minutes (1-10080). Leave out to keep it until changed")
        })
    }
];

const HIGH_RISK_NOTE = "Always asks the user to approve, even in risk mode.";

const HIGH_RISK_TOOLS: McpTool[] = [
    {
        name: "open_dm", title: "Open DM", description: `Start (or find) a DM with someone and return its channel id. ${HIGH_RISK_NOTE}`,
        inputSchema: obj({ user_id: str("User id") }, ["user_id"]), annotations: { openWorldHint: true }
    },
    {
        name: "send_friend_request", title: "Send friend request", description: `Send a friend request. ${HIGH_RISK_NOTE}`,
        inputSchema: obj({ user_id: str("User id") }, ["user_id"]), annotations: { openWorldHint: true }
    },
    {
        name: "leave_server", title: "Leave server", description: `Leave a server. ${HIGH_RISK_NOTE}`,
        inputSchema: obj({ server_id: str("Server id") }, ["server_id"]), annotations: { destructiveHint: true }
    },
    {
        name: "timeout_member", title: "Time out member", description: `Time a member out, if the user has permission. ${HIGH_RISK_NOTE}`,
        inputSchema: obj({ server_id: str("Server id"), user_id: str("User id"), minutes: num("How long, 1-40320 (28 days). 0 removes a timeout"), reason: str("Optional reason for the audit log") }, ["server_id", "user_id", "minutes"]),
        annotations: { destructiveHint: true }
    },
    {
        name: "kick_member", title: "Kick member", description: `Kick a member, if the user has permission. ${HIGH_RISK_NOTE}`,
        inputSchema: obj({ server_id: str("Server id"), user_id: str("User id"), reason: str("Optional reason for the audit log") }, ["server_id", "user_id"]),
        annotations: { destructiveHint: true }
    },
    {
        name: "ban_member", title: "Ban member", description: `Ban a member, if the user has permission. ${HIGH_RISK_NOTE}`,
        inputSchema: obj({ server_id: str("Server id"), user_id: str("User id"), reason: str("Optional reason for the audit log") }, ["server_id", "user_id"]),
        annotations: { destructiveHint: true }
    }
];

function activeTools() {
    const list = [...READ_TOOLS, ...LOCAL_TOOLS];
    if (settings.store.allowSending) list.push(...actionTools());
    if (settings.store.allowHighRisk) list.push(...HIGH_RISK_TOOLS);
    return list;
}

const sendLimit = () => settings.store.riskMode ? RISK_SEND_LIMIT : SEND_LIMIT;

function confirmRiskMode() {
    let decided = false;
    const decide = (on: boolean) => {
        if (decided) return;
        decided = true;
        if (on) {
            showToast({ text: "Risk mode on: AI apps can now act without asking", variant: "default" });
            restart();
        } else {
            // Turning it back off fires this setting's onChange, which restarts the server
            settings.store.riskMode = false;
            showToast({ text: "Risk mode stays off. Close and reopen these settings to refresh the switch", variant: "default" });
        }
    };
    Alerts.show({
        title: "Turn on risk mode?",
        body: (
            <div>
                <Paragraph className={Margins.bottom8}>
                    AI apps connected to RustCord will send messages, react, edit, delete, upload and change your status
                    <b> as you, without asking first</b>. You'll only see a small notice after each one.
                </Paragraph>
                <Paragraph>
                    Discord doesn't allow automating user accounts, so this makes it more likely your account gets
                    flagged or banned. RustCord still stops at {RISK_SEND_LIMIT} actions a minute, and the extra-risky actions always ask.
                </Paragraph>
            </div>
        ),
        confirmText: "Turn on",
        cancelText: "Keep asking me",
        onConfirm: () => decide(true),
        onCancel: () => decide(false),
        onCloseCallback: () => decide(false)
    });
}

function text(value: unknown) {
    return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 1) }] };
}

function fail(message: string) {
    return { content: [{ type: "text", text: message }], isError: true };
}

const displayName = (u: any): string | undefined => u?.global_name || u?.globalName || u?.username;

function describeChannel(id: string) {
    const ch = ChannelStore.getChannel(id);
    if (!ch) return { id };
    const guild = ch.guild_id ? GuildStore.getGuild(ch.guild_id) : null;
    const dmName = !ch.guild_id
        ? ch.name || ch.recipients?.map(r => UserStore.getUser(r)?.username ?? r).join(", ")
        : undefined;
    return {
        id: ch.id,
        name: guild ? `#${ch.name}` : dmName,
        server: guild ? { id: guild.id, name: guild.name } : undefined,
        type: guild ? (ch.isThread?.() ? "thread" : "channel") : ch.isGroupDM?.() ? "group_dm" : "dm"
    };
}

function placeName(channelId: string) {
    const where = describeChannel(channelId);
    return where.server ? `${where.name} in ${where.server.name}` : `your DM with ${where.name ?? "someone"}`;
}

function canView(channelId: string) {
    const ch = ChannelStore.getChannel(channelId);
    if (!ch) return false;
    if (!ch.guild_id) return true;
    return PermissionStore.can(PermissionsBits.VIEW_CHANNEL, ch) && PermissionStore.can(PermissionsBits.READ_MESSAGE_HISTORY, ch);
}

function formatMessage(m: any) {
    return {
        id: m.id,
        time: m.timestamp,
        edited: m.edited_timestamp || undefined,
        author: m.author ? { id: m.author.id, name: displayName(m.author) } : undefined,
        content: m.content,
        reply_to: m.message_reference?.message_id,
        attachments: m.attachments?.length ? m.attachments.map((a: any) => a.filename) : undefined,
        embeds: m.embeds?.length || undefined,
        reactions: m.reactions?.length ? m.reactions.map((r: any) => `${r.emoji.name} ${r.count}`) : undefined
    };
}

async function fetchMessage(channelId: string, messageId: string) {
    const res = await RestAPI.get({ url: Constants.Endpoints.MESSAGES(channelId), query: { around: messageId, limit: 1 }, retries: 1 });
    return (res.body as any[]).find(m => m.id === messageId) ?? null;
}

function rateLimited() {
    const now = Date.now();
    while (recentSends.length && now - recentSends[0] > SEND_WINDOW_MS) recentSends.shift();
    return recentSends.length >= sendLimit();
}

function askApproval(title: string, body: ReactNode, confirmText: string) {
    return new Promise<boolean>(resolve => {
        let settled = false;
        const done = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
        };
        Alerts.show({
            title,
            body: (
                <div>
                    {body}
                    <Paragraph className={Margins.top8}>Nothing happens unless you press {confirmText}.</Paragraph>
                </div>
            ),
            confirmText,
            cancelText: "Don't",
            onConfirm: () => done(true),
            onCancel: () => done(false),
            onCloseCallback: () => done(false)
        });
        setTimeout(() => done(false), APPROVAL_TIMEOUT_MS);
    });
}

const said = (what: ReactNode) => <Paragraph className={Margins.bottom8}>{lastClientName} wants to {what}</Paragraph>;

const APPROVED = "Done.";

// Runs an action that changes something: checks the rate limit, asks unless risk mode is on, and leaves a notice
// ---------- action log ----------

/** How an action was handled: approved in a prompt, denied, or done without asking in risk mode (popup shown or quiet) */
type ActionOutcome = "approved" | "denied" | "auto" | "auto-quiet" | "failed";
interface ActionLogEntry { time: number; client: string; tool: string; summary: string; outcome: ActionOutcome; }

const ACTION_LOG_KEY = "DiscordMCP_actionLog";
const ACTION_LOG_MAX = 500;
let actionLogWrite = Promise.resolve();

function logAction(entry: Omit<ActionLogEntry, "time">) {
    // Chain writes so concurrent actions can't overwrite each other's entries
    actionLogWrite = actionLogWrite
        .then(() => DataStore.update<ActionLogEntry[]>(ACTION_LOG_KEY, (log = []) => {
            log.push({ time: Date.now(), ...entry });
            return log.length > ACTION_LOG_MAX ? log.slice(-ACTION_LOG_MAX) : log;
        }))
        .then(() => { }, e => logger.error("Couldn't write the action log", e));
}

/** These always show the risk-mode popup, whatever the quiet list says */
const ALWAYS_NOTIFY_TOOLS = new Set([
    "send_message", "schedule_message", "edit_message", "delete_message", "upload_file",
    "ban_member", "kick_member", "timeout_member", "leave_server", "send_friend_request", "open_dm"
]);

function isQuietAction(client: string, tool: string) {
    if (ALWAYS_NOTIFY_TOOLS.has(tool)) return false;
    const c = client.toLowerCase();
    return settings.store.quietActions.split(",").some(raw => {
        const entry = raw.trim().toLowerCase();
        const at = entry.lastIndexOf(":");
        if (at <= 0) return false;
        const app = entry.slice(0, at).trim(), t = entry.slice(at + 1).trim();
        return app === c && (t === "*" || t === tool);
    });
}

async function act(tool: string, client: string, opts: { summary: string; body: ReactNode; confirmText: string; alwaysAsk?: boolean; }, run: () => Promise<unknown>) {
    if (rateLimited()) return fail(`Slow down: at most ${sendLimit()} actions a minute.`);
    const ask = opts.alwaysAsk || !settings.store.riskMode;
    if (ask && !await askApproval(`${lastClientName} wants to ${opts.summary}`, opts.body, opts.confirmText)) {
        logAction({ client, tool, summary: opts.summary, outcome: "denied" });
        return text("The user did not approve this, so nothing happened.");
    }
    recentSends.push(Date.now());
    const quiet = !ask && isQuietAction(client, tool);
    try {
        await run();
    } catch (e) {
        logAction({ client, tool, summary: opts.summary, outcome: "failed" });
        throw e;
    }
    logAction({ client, tool, summary: opts.summary, outcome: ask ? "approved" : quiet ? "auto-quiet" : "auto" });
    if (!ask && !quiet) showToast({ text: `${client}: ${opts.summary}`, variant: "default" });
    return text(APPROVED);
}

const emojiPath = (emoji: string) => encodeURIComponent(emoji.trim().replace(/^<a?:/, "").replace(/>$/, ""));

function memberInfo(guildId: string, userId: string) {
    const member = GuildMemberStore.getMember(guildId, userId);
    const user = UserStore.getUser(userId);
    return {
        id: userId,
        name: member?.nick || displayName(user) || userId,
        username: user?.username as string | undefined,
        status: PresenceStore.getStatus(userId),
        roles: member?.roles.map(r => GuildRoleStore.getRole(guildId, r)?.name).filter(Boolean)
    };
}

const auditReason = (reason?: unknown) => reason ? { "X-Audit-Log-Reason": encodeURIComponent(String(reason)) } : undefined;

function requireGuildPermission(guildId: string, perm: bigint) {
    const guild = GuildStore.getGuild(guildId);
    if (!guild) return "Unknown server id.";
    if (!PermissionStore.can(perm, guild)) return "You don't have permission to do that in this server.";
    return null;
}

const pluginOff = (name: string) => fail(`The ${name} plugin is off. Ask the user to turn it on.`);

async function runTool(name: string, args: Record<string, any>, client: string) {
    const channelId = String(args.channel_id ?? "");
    const messageId = String(args.message_id ?? "");
    const guildId = String(args.server_id ?? "");
    const userId = String(args.user_id ?? "");
    const channel = channelId ? ChannelStore.getChannel(channelId) : undefined;

    switch (name) {
        // ----- reading -----
        case "whoami": {
            const me = UserStore.getCurrentUser();
            return text({ id: me.id, username: me.username, display_name: me.globalName ?? me.username, status: PresenceStore.getStatus(me.id) });
        }
        case "current_channel": {
            const id = SelectedChannelStore.getChannelId();
            return id ? text(describeChannel(id)) : text("No channel is open.");
        }
        case "list_servers": {
            const ids: string[] = SortedGuildStore.getFlattenedGuildIds?.() ?? Object.keys(GuildStore.getGuilds());
            return text(ids.map(id => GuildStore.getGuild(id)).filter(Boolean).map(g => ({ id: g.id, name: g.name })));
        }
        case "list_channels": {
            if (!GuildStore.getGuild(guildId)) return fail("Unknown server id. Use list_servers first.");
            const selectable = GuildChannelStore.getChannels(guildId)?.SELECTABLE ?? [];
            return text(selectable
                .map(({ channel }) => channel)
                .filter(ch => PermissionStore.can(PermissionsBits.VIEW_CHANNEL, ch))
                .map(ch => ({ id: ch.id, name: `#${ch.name}`, topic: ch.topic || undefined, forum: ch.isForumChannel?.() || undefined })));
        }
        case "list_dms": {
            const limit = Math.min(Math.max(Number(args.limit) || 30, 1), 100);
            return text(ChannelStore.getSortedPrivateChannels().slice(0, limit).map(ch => describeChannel(ch.id)));
        }
        case "read_messages": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const limit = Math.min(Math.max(Number(args.limit) || 25, 1), 100);
            const res = await RestAPI.get({
                url: Constants.Endpoints.MESSAGES(channelId),
                query: { limit, ...(args.before ? { before: String(args.before) } : {}), ...(args.after ? { after: String(args.after) } : {}) },
                retries: 1
            });
            const messages = (res.body as any[]).map(formatMessage).reverse();
            return text({ channel: describeChannel(channelId), messages });
        }
        case "get_message": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const m = await fetchMessage(channelId, messageId);
            if (!m) return fail("Message not found.");
            return text({
                channel: describeChannel(channelId),
                ...formatMessage(m),
                attachments: m.attachments?.map((a: any, index: number) => ({ index, filename: a.filename, type: a.content_type, size: a.size, url: a.url })),
                embeds: m.embeds?.map((e: any) => ({ title: e.title, description: e.description, url: e.url })),
                reactions: m.reactions?.map((r: any) => ({ emoji: r.emoji.id ? `${r.emoji.name}:${r.emoji.id}` : r.emoji.name, count: r.count, mine: r.me }))
            });
        }
        case "view_image": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const m = await fetchMessage(channelId, messageId);
            const attachment = m?.attachments?.[Number(args.index) || 0];
            if (!attachment) return fail("That message has no attachment at that index.");
            const img = await Native.fetchImage(attachment.url);
            if (img.error) return fail(img.error);
            return { content: [{ type: "image", data: img.data, mimeType: img.mimeType }] };
        }
        case "search_messages": {
            const query = String(args.query ?? "").trim();
            if (!query) return fail("Give some text to search for.");
            let url: string;
            if (guildId) {
                if (!GuildStore.getGuild(guildId)) return fail("Unknown server id.");
                url = `/guilds/${guildId}/messages/search`;
            } else if (channelId) {
                if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
                url = `/channels/${channelId}/messages/search`;
            } else {
                return fail("Give a server_id or a channel_id to search in.");
            }
            const res = await RestAPI.get({ url, query: { content: query }, retries: 1 });
            if (res.status === 202) return text("Discord is still indexing this place for search. Try again in a few seconds.");
            const hits = (res.body?.messages ?? []).map((group: any[]) => group[0]).filter(Boolean);
            return text({
                total: res.body?.total_results ?? hits.length,
                results: hits.map((m: any) => ({ channel: describeChannel(m.channel_id), ...formatMessage(m) }))
            });
        }
        case "list_threads": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const res = await RestAPI.get({
                url: `/channels/${channelId}/threads/search`,
                query: { archived: !!args.archived, sort_by: "last_message_time", sort_order: "desc", limit: 25 },
                retries: 1
            });
            return text((res.body?.threads ?? []).map((t: any) => ({
                id: t.id, name: t.name, messages: t.message_count, archived: t.thread_metadata?.archived || undefined
            })));
        }
        case "get_pins": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const res = await RestAPI.get({ url: `/channels/${channelId}/pins`, retries: 1 });
            return text((res.body as any[]).map(formatMessage));
        }
        case "list_members": {
            if (!GuildStore.getGuild(guildId)) return fail("Unknown server id.");
            const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 200);
            const query = String(args.query ?? "").toLowerCase();
            const members = GuildMemberStore.getMemberIds(guildId)
                .map(id => memberInfo(guildId, id))
                .filter(m => !query || m.name.toLowerCase().includes(query) || m.username?.toLowerCase().includes(query));
            return text({ loaded: members.length, members: members.slice(0, limit) });
        }
        case "list_roles": {
            if (!GuildStore.getGuild(guildId)) return fail("Unknown server id.");
            return text(GuildRoleStore.getSortedRoles(guildId).map(r => ({ id: r.id, name: r.name })));
        }
        case "get_unread": {
            const limit = Math.min(Math.max(Number(args.limit) || 30, 1), 100);
            const guildIds: string[] = SortedGuildStore.getFlattenedGuildIds?.() ?? Object.keys(GuildStore.getGuilds());
            const guildChannels = guildIds.flatMap(id => (GuildChannelStore.getChannels(id)?.SELECTABLE ?? []).map(({ channel }) => channel));
            const unread = [...guildChannels, ...ChannelStore.getSortedPrivateChannels()]
                .filter(ch => ReadStateStore.hasUnread(ch.id) || ReadStateStore.getMentionCount(ch.id) > 0)
                .filter(ch => !ch.guild_id || PermissionStore.can(PermissionsBits.VIEW_CHANNEL, ch))
                .map(ch => ({ ...describeChannel(ch.id), mentions: ReadStateStore.getMentionCount(ch.id), unread_since: ReadStateStore.ackMessageId(ch.id) ?? undefined }))
                .sort((a, b) => b.mentions - a.mentions);
            return text({ total: unread.length, channels: unread.slice(0, limit), tip: "Use read_messages with after=unread_since to read what's new." });
        }
        case "get_mentions": {
            const limit = Math.min(Math.max(Number(args.limit) || 25, 1), 50);
            const res = await RestAPI.get({ url: "/users/@me/mentions", query: { limit, roles: true, everyone: true }, retries: 1 });
            return text((res.body as any[]).map(m => ({ channel: describeChannel(m.channel_id), ...formatMessage(m) })));
        }
        case "get_user": {
            const user = UserStore.getUser(userId) ?? await UserUtils.getUser(userId).catch(() => null);
            if (!user) return fail("No user with that id.");
            return text({
                id: user.id, username: user.username, display_name: user.globalName ?? user.username,
                bot: user.bot || undefined, status: PresenceStore.getStatus(user.id), friend: RelationshipStore.isFriend(user.id) || undefined
            });
        }
        case "list_bookmarks":
            if (!isPluginEnabled("Bookmarks")) return pluginOff("Bookmarks");
            return text(listBookmarks());
        case "list_scheduled":
            if (!isPluginEnabled("ScheduledMessages")) return pluginOff("ScheduledMessages");
            return text(listScheduled().map(m => ({ ...m, channel: describeChannel(m.channelId), sendAt: new Date(m.sendAt).toISOString() })));

        // ----- on the user's own screen -----
        case "open_channel": {
            if (!channel) return fail("Unknown channel id.");
            NavigationRouter.transitionTo(`/channels/${channel.guild_id ?? "@me"}/${channelId}${messageId ? `/${messageId}` : ""}`);
            return text("Opened.");
        }
        case "draft_message": {
            if (!channel) return fail("Unknown channel id.");
            if (SelectedChannelStore.getChannelId() !== channelId) {
                NavigationRouter.transitionTo(`/channels/${channel.guild_id ?? "@me"}/${channelId}`);
                await new Promise(r => setTimeout(r, 400));
            }
            insertTextIntoChatInputBox(String(args.content ?? ""));
            return text("The text is in the user's message box. They can edit it and press Enter to send.");
        }
        case "bookmark_message": {
            if (!isPluginEnabled("Bookmarks")) return pluginOff("Bookmarks");
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const m = await fetchMessage(channelId, messageId);
            if (!m) return fail("Message not found.");
            const saved = saveBookmark({
                messageId, channelId, guildId: channel?.guild_id ?? undefined,
                author: displayName(m.author) ?? "Unknown",
                content: m.content || (m.attachments?.length ? `[${m.attachments.length} attachment(s)]` : "[embed]"),
                timestamp: new Date(m.timestamp).getTime(),
                folder: args.folder ? String(args.folder) : undefined
            });
            return text(saved ? "Bookmarked." : "It was already bookmarked.");
        }
        case "open_invite": {
            const code = String(args.invite ?? "").trim()
                .replace(/^(https?:\/\/)?(www\.)?(discord\.gg|discord(app)?\.com\/invite)\//, "")
                .split(/[/?#]/)[0];
            if (!code) return fail("Give an invite code.");
            const joined = await openInviteModal(code);
            return text(joined ? "The user joined the server." : "The user closed the invite without joining.");
        }
    }

    if (actionTools().some(t => t.name === name)) {
        if (!settings.store.allowSending) return fail("Actions are turned off in RustCord.");
        return runAction(name, args, channelId, messageId, channel, client);
    }

    if (HIGH_RISK_TOOLS.some(t => t.name === name)) {
        if (!settings.store.allowHighRisk) return fail("Extra-risky actions are turned off in RustCord.");
        return runHighRisk(name, args, guildId, userId, client);
    }

    return fail(`Unknown tool: ${name}`);
}

async function runAction(name: string, args: Record<string, any>, channelId: string, messageId: string, channel: any, client: string) {
    switch (name) {
        case "send_message": {
            const content = String(args.content ?? "");
            if (!channel) return fail("Unknown channel id.");
            if (!content.trim()) return fail("The message is empty.");
            if (content.length > 2000) return fail("Messages can be at most 2000 characters.");
            if (channel.guild_id && !PermissionStore.can(PermissionsBits.SEND_MESSAGES, channel)) return fail("You can't send messages there.");
            return act(name, client, {
                summary: `send a message to ${placeName(channelId)}`,
                body: <>{said(<>send this to <b>{placeName(channelId)}</b>:</>)}<CodeBlock lang="" content={content} /></>,
                confirmText: "Send"
            }, () => {
                const reply = args.reply_to_message_id
                    ? { messageReference: { channel_id: channelId, guild_id: channel.guild_id, message_id: String(args.reply_to_message_id) } }
                    : {};
                // Don't wait for the channel to be "ready": Discord only loads a channel when it's opened,
                // so waiting held the message until the user looked at that DM or channel
                return sendMessage(channelId, { content }, false, reply as any);
            });
        }
        case "schedule_message": {
            if (!isPluginEnabled("ScheduledMessages")) return pluginOff("ScheduledMessages");
            const content = String(args.content ?? "");
            const when = String(args.when ?? "");
            if (!channel) return fail("Unknown channel id.");
            if (!content.trim() || content.length > 2000) return fail("The message must be 1-2000 characters.");
            let queued: { id: string; sendAt: number; } | null = null;
            const result = await act(name, client, {
                summary: `schedule a message to ${placeName(channelId)} (${when})`,
                body: <>{said(<>schedule this for <b>{when}</b> in <b>{placeName(channelId)}</b>:</>)}<CodeBlock lang="" content={content} /></>,
                confirmText: "Schedule"
            }, async () => {
                queued = await scheduleMessage(channelId, content, when);
            });
            if (result.content[0].text !== APPROVED) return result;
            const q = queued as { id: string; sendAt: number; } | null;
            return q
                ? text(`Scheduled for ${new Date(q.sendAt).toISOString()} (id ${q.id}).`)
                : fail("I couldn't read that time, or it's in the past. Try 30m, 1h30m, 18:30 or an ISO date.");
        }
        case "upload_file": {
            if (!channel) return fail("Unknown channel id.");
            if (channel.guild_id && !PermissionStore.can(PermissionsBits.ATTACH_FILES, channel)) return fail("You can't upload files there.");
            const filename = String(args.filename ?? "file").replace(/[\\/]/g, "_");
            let bytes: Uint8Array;
            try {
                bytes = Uint8Array.from(atob(String(args.data_base64 ?? "")), c => c.charCodeAt(0));
            } catch {
                return fail("data_base64 isn't valid base64.");
            }
            if (!bytes.length) return fail("The file is empty.");
            if (bytes.length > 8 * 1024 * 1024) return fail("Files can be at most 8MB.");
            const content = String(args.content ?? "");
            return act(name, client, {
                summary: `upload ${filename} to ${placeName(channelId)}`,
                body: (
                    <>
                        {said(<>upload <b>{filename}</b> ({Math.ceil(bytes.length / 1024)} KB) to <b>{placeName(channelId)}</b>{content ? " with this message:" : "."}</>)}
                        {content && <CodeBlock lang="" content={content} />}
                    </>
                ),
                confirmText: "Upload"
            }, async () => {
                const slot = await RestAPI.post({
                    url: `/channels/${channelId}/attachments`,
                    body: { files: [{ id: "0", filename, file_size: bytes.length }] }
                });
                const { upload_url, upload_filename } = slot.body.attachments[0];
                const put = await fetch(upload_url, { method: "PUT", body: bytes as BodyInit });
                if (!put.ok) throw new Error(`Upload failed (${put.status})`);
                await RestAPI.post({
                    url: Constants.Endpoints.MESSAGES(channelId),
                    body: {
                        content,
                        nonce: String((BigInt(Date.now()) - 1420070400000n) << 22n),
                        attachments: [{ id: "0", filename, uploaded_filename: upload_filename }]
                    }
                });
            });
        }
        case "add_reaction":
        case "remove_reaction": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const emoji = String(args.emoji ?? "");
            if (!emoji.trim()) return fail("Give an emoji.");
            const adding = name === "add_reaction";
            if (adding && channel?.guild_id && !PermissionStore.can(PermissionsBits.ADD_REACTIONS, channel)) return fail("You can't react there.");
            const url = `/channels/${channelId}/messages/${messageId}/reactions/${emojiPath(emoji)}/@me`;
            return act(name, client, {
                summary: `${adding ? "react with" : "remove your reaction"} ${emoji} in ${placeName(channelId)}`,
                body: said(<>{adding ? "react with" : "remove your"} <b>{emoji}</b> {adding ? "on" : "reaction from"} a message in <b>{placeName(channelId)}</b>.</>),
                confirmText: adding ? "React" : "Remove"
            }, () => adding ? RestAPI.put({ url }) : RestAPI.del({ url }));
        }
        case "edit_message":
        case "delete_message": {
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const m = await fetchMessage(channelId, messageId);
            if (!m) return fail("Message not found.");
            if (m.author?.id !== UserStore.getCurrentUser().id) return fail("You can only change your own messages.");
            const url = `${Constants.Endpoints.MESSAGES(channelId)}/${messageId}`;
            if (name === "edit_message") {
                const content = String(args.content ?? "");
                if (!content.trim() || content.length > 2000) return fail("The new text must be 1-2000 characters.");
                return act(name, client, {
                    summary: `edit your message in ${placeName(channelId)}`,
                    body: (
                        <>
                            {said(<>change your message in <b>{placeName(channelId)}</b> from:</>)}
                            <CodeBlock lang="" content={m.content || "(no text)"} />
                            <Paragraph className={classes(Margins.top8, Margins.bottom8)}>to:</Paragraph>
                            <CodeBlock lang="" content={content} />
                        </>
                    ),
                    confirmText: "Edit"
                }, () => RestAPI.patch({ url, body: { content } }));
            }
            return act(name, client, {
                summary: `delete your message in ${placeName(channelId)}`,
                body: <>{said(<>delete your message in <b>{placeName(channelId)}</b>:</>)}<CodeBlock lang="" content={m.content || "(no text)"} /></>,
                confirmText: "Delete"
            }, () => RestAPI.del({ url }));
        }
        case "set_status": {
            const status = args.status ? String(args.status) : undefined;
            const custom = args.custom_text === undefined ? undefined : String(args.custom_text).slice(0, 128);
            const emoji = args.emoji ? String(args.emoji).trim().slice(0, 32) : "";
            const clearAfter = args.clear_after_minutes === undefined ? 0 : Number(args.clear_after_minutes);
            if (!Number.isFinite(clearAfter) || clearAfter < 0 || clearAfter > 10080) return fail("clear_after_minutes must be between 1 and 10080.");
            if (status && !["online", "idle", "dnd", "invisible"].includes(status)) return fail("status must be online, idle, dnd or invisible.");
            if (!status && custom === undefined) return fail("Give a status, custom_text, or both.");
            const parts = [
                status && `status to ${status}`,
                custom !== undefined && (custom ? `custom status to "${emoji ? emoji + " " : ""}${custom}"${clearAfter ? ` for ${clearAfter} min` : ""}` : "custom status to nothing")
            ].filter(Boolean).join(" and ");
            return act(name, client, {
                summary: `set your ${parts}`,
                body: said(<>set your <b>{parts}</b>.</>),
                confirmText: "Change"
            }, async () => {
                if (status) await StatusSetting.updateSetting(status);
                if (custom !== undefined) {
                    // Every field of Discord's CustomStatus message has to be set: its encoder throws
                    // "unknown value undefined" on a missing one (createdAtMs was added in late 2026)
                    const now = Date.now();
                    await CustomStatusSetting.updateSetting(custom ? {
                        text: custom,
                        emojiId: "0",
                        emojiName: emoji,
                        expiresAtMs: clearAfter ? String(now + Math.round(clearAfter * 60_000)) : "0",
                        createdAtMs: String(now)
                    } : undefined);
                }
            });
        }
    }
    return fail(`Unknown tool: ${name}`);
}

async function runHighRisk(name: string, args: Record<string, any>, guildId: string, userId: string, client: string) {
    const guild = guildId ? GuildStore.getGuild(guildId) : undefined;
    const who = () => displayName(UserStore.getUser(userId)) ?? userId;
    const alwaysAsk = true;

    switch (name) {
        case "open_dm": {
            const existing = ChannelStore.getDMFromUserId(userId);
            if (existing) return text({ channel_id: existing, note: "You already have a DM with them." });
            const user = UserStore.getUser(userId) ?? await UserUtils.getUser(userId).catch(() => null);
            if (!user) return fail("No user with that id.");
            let dmId = "";
            const result = await act(name, client, {
                summary: `start a DM with ${displayName(user)}`,
                body: said(<>start a new DM with <b>{displayName(user)}</b> (@{user.username}).</>),
                confirmText: "Start DM",
                alwaysAsk
            }, async () => {
                const res = await RestAPI.post({ url: "/users/@me/channels", body: { recipients: [userId] } });
                dmId = res.body.id;
            });
            return dmId ? text({ channel_id: dmId }) : result;
        }
        case "send_friend_request": {
            if (RelationshipStore.isFriend(userId)) return text("You're already friends.");
            return act(name, client, {
                summary: `send a friend request to ${who()}`,
                body: said(<>send a friend request to <b>{who()}</b>.</>),
                confirmText: "Send request",
                alwaysAsk
            }, () => RestAPI.put({ url: `/users/@me/relationships/${userId}`, body: {} }));
        }
        case "leave_server": {
            if (!guild) return fail("Unknown server id.");
            if (guild.ownerId === UserStore.getCurrentUser().id) return fail("You own this server, so you can't leave it.");
            return act(name, client, {
                summary: `leave ${guild.name}`,
                body: said(<>leave the server <b>{guild.name}</b>.</>),
                confirmText: "Leave",
                alwaysAsk
            }, () => RestAPI.del({ url: `/users/@me/guilds/${guildId}`, body: { lurking: false } }));
        }
        case "timeout_member": {
            const problem = requireGuildPermission(guildId, PermissionsBits.MODERATE_MEMBERS);
            if (problem) return fail(problem);
            const minutes = Math.min(Math.max(Number(args.minutes) || 0, 0), 40320);
            const until = minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : null;
            const reason = args.reason ? ` Reason: ${args.reason}` : "";
            return act(name, client, {
                summary: minutes ? `time out ${who()} for ${minutes} min in ${guild!.name}` : `remove ${who()}'s timeout in ${guild!.name}`,
                body: said(<>{minutes ? <>time out <b>{who()}</b> for <b>{minutes} minutes</b></> : <>remove <b>{who()}</b>'s timeout</>} in <b>{guild!.name}</b>.{reason}</>),
                confirmText: minutes ? "Time out" : "Remove timeout",
                alwaysAsk
            }, () => RestAPI.patch({ url: `/guilds/${guildId}/members/${userId}`, body: { communication_disabled_until: until }, headers: auditReason(args.reason) } as any));
        }
        case "kick_member":
        case "ban_member": {
            const banning = name === "ban_member";
            const problem = requireGuildPermission(guildId, banning ? PermissionsBits.BAN_MEMBERS : PermissionsBits.KICK_MEMBERS);
            if (problem) return fail(problem);
            const reason = args.reason ? ` Reason: ${args.reason}` : "";
            return act(name, client, {
                summary: `${banning ? "ban" : "kick"} ${who()} from ${guild!.name}`,
                body: said(<>{banning ? "ban" : "kick"} <b>{who()}</b> from <b>{guild!.name}</b>.{reason}</>),
                confirmText: banning ? "Ban" : "Kick",
                alwaysAsk
            }, () => banning
                ? RestAPI.put({ url: `/guilds/${guildId}/bans/${userId}`, body: { delete_message_seconds: 0 }, headers: auditReason(args.reason) } as any)
                : RestAPI.del({ url: `/guilds/${guildId}/members/${userId}`, headers: auditReason(args.reason) } as any));
        }
    }
    return fail(`Unknown tool: ${name}`);
}

// ---------- server lifecycle ----------

async function start() {
    token = await DataStore.get<string>(TOKEN_KEY) ?? "";
    if (!token) {
        token = newToken();
        await DataStore.set(TOKEN_KEY, token);
    }
    const extraAllowedHosts = settings.store.allowedHosts.split(",").map(h => h.trim()).filter(Boolean);
    const result = await Native.startServer(settings.store.port, token, activeTools(), extraAllowedHosts);
    setStatus(result.ok ? { running: true } : { running: false, error: result.error });
    if (!result.ok) logger.error("Failed to start MCP server:", result.error);
}

async function restart() {
    if (!status.running && !status.error) return;
    await start();
}

async function rotateToken() {
    token = newToken();
    await DataStore.set(TOKEN_KEY, token);
    await start();
    showToast({ text: "New token made. Update it in your AI apps.", variant: "success" });
}

// ---------- settings panel ----------

const OUTCOME_LABEL: Record<ActionOutcome, string> = {
    "approved": "you approved",
    "denied": "you said no",
    "auto": "risk mode, popup shown",
    "auto-quiet": "risk mode, popup hidden",
    "failed": "failed"
};

function ActionLogPanel() {
    const [log, setLog] = useState<ActionLogEntry[] | null>(null);
    const [open, setOpen] = useState(false);

    const load = () => actionLogWrite.then(() => DataStore.get<ActionLogEntry[]>(ACTION_LOG_KEY)).then(l => setLog((l ?? []).slice().reverse()));
    useEffect(() => { if (open) load(); }, [open]);

    return (
        <section className={Margins.top16}>
            <Heading tag="h5">Action log</Heading>
            <Paragraph className={Margins.bottom8}>
                Every action an AI app took or asked for, newest first (the last {ACTION_LOG_MAX}). Actions with hidden popups are listed here too.
            </Paragraph>
            <div style={{ display: "flex", gap: 8 }}>
                <Button size="small" onClick={() => open ? load() : setOpen(true)}>{open ? "Refresh" : "Show action log"}</Button>
                {open && <Button size="small" variant="dangerPrimary" onClick={async () => {
                    await actionLogWrite;
                    await DataStore.del(ACTION_LOG_KEY);
                    setLog([]);
                }}>Clear</Button>}
            </div>
            {open && log && (
                log.length === 0
                    ? <Paragraph className={Margins.top8}>Nothing yet.</Paragraph>
                    : <div className={Margins.top8} style={{ maxHeight: 320, overflowY: "auto", fontSize: 13, lineHeight: 1.5 }}>
                        {log.map(e => (
                            <div key={`${e.time}-${e.tool}-${e.summary}`} style={{ padding: "4px 0", borderBottom: "1px solid var(--background-modifier-accent)" }}>
                                <b>{new Date(e.time).toLocaleString()}</b> · {e.client} · <code>{e.tool}</code> · {OUTCOME_LABEL[e.outcome]}
                                <div style={{ color: "var(--text-muted)" }}>{e.summary}</div>
                            </div>
                        ))}
                    </div>
            )}
        </section>
    );
}

function SetupPanel() {
    const [, rerender] = useState(0);
    useEffect(() => {
        const listener = () => rerender(n => n + 1);
        statusListeners.add(listener);
        return () => void statusListeners.delete(listener);
    }, []);

    const url = `http://127.0.0.1:${settings.store.port}/mcp`;
    const shownToken = token || "(enable the plugin to make a token)";
    const claudeCmd = `claude mcp add --transport http discord ${url} --header "Authorization: Bearer ${shownToken}"`;
    const codexToml = `[mcp_servers.discord]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${shownToken}" }`;
    const jsonConfig = JSON.stringify({ mcpServers: { discord: { type: "http", url, headers: { Authorization: `Bearer ${shownToken}` } } } }, null, 2);

    return (
        <div>
            <Heading>Status</Heading>
            <Paragraph className={Margins.bottom16}>
                {status.running
                    ? `Running at ${url}`
                    : status.error
                        ? `Not running: ${status.error}. Try another port.`
                        : "Not running. Enable the plugin to start it."}
            </Paragraph>

            <Heading>Token</Heading>
            <Paragraph className={Margins.bottom8}>
                AI apps need this token to connect. Treat it like a password: anything with it can read your Discord.
            </Paragraph>
            <div style={{ display: "flex", gap: 8 }} className={Margins.bottom16}>
                <Button size="small" disabled={!token} onClick={() => copyWithToast(token, "Token copied")}>Copy token</Button>
                <Button size="small" variant="secondary" disabled={!token} onClick={rotateToken}>Make a new token</Button>
            </div>

            <Heading>Claude Code</Heading>
            <Paragraph className={Margins.bottom8}>Run this in a terminal:</Paragraph>
            <CodeBlock lang="sh" content={claudeCmd} />
            <Button size="small" className={Margins.top8} disabled={!token} onClick={() => copyWithToast(claudeCmd)}>Copy command</Button>

            <Heading className={Margins.top16}>Codex</Heading>
            <Paragraph className={Margins.bottom8}>Add this to ~/.codex/config.toml:</Paragraph>
            <CodeBlock lang="toml" content={codexToml} />
            <Button size="small" className={Margins.top8} disabled={!token} onClick={() => copyWithToast(codexToml)}>Copy config</Button>

            <Heading className={Margins.top16}>Claude Desktop, Cursor and others</Heading>
            <Paragraph className={Margins.bottom8}>Most apps accept this JSON in their MCP settings:</Paragraph>
            <CodeBlock lang="json" content={jsonConfig} />
            <Button size="small" className={Margins.top8} disabled={!token} onClick={() => copyWithToast(jsonConfig)}>Copy JSON</Button>
        </div>
    );
}

export default definePlugin({
    name: "DiscordMCP",
    description: "Lets AI apps like Claude and Codex use your Discord over MCP. Anything that changes something needs your approval first, unless you turn on risk mode",
    authors: [Devs.BallisticOK],
    settings,

    start,

    stop() {
        Native.stopServer();
        setStatus({ running: false });
    },

    // Called from the main process
    // Only called for initialize requests
    onClientConnected(name: string, _version?: string) {
        lastClientName = name || "An AI app";
        if (shouldShowConnectPopup(lastClientName)) {
            showToast({ text: `${lastClientName} connected to Discord through RustCord`, variant: "default" });
        }
    },

    // clientName comes from the request's MCP session; stateless requests keep the last known name
    async callTool(name: string, args: Record<string, any>, clientName?: string | null) {
        if (clientName) lastClientName = clientName;
        const client = clientName || lastClientName;
        try {
            return await runTool(name, args ?? {}, client);
        } catch (e: any) {
            logger.error(`Tool ${name} failed`, e);
            return fail(`Error: ${e?.body?.message ?? e?.message ?? String(e)}`);
        }
    }
});
