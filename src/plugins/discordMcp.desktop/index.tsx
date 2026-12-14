/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 BallisticOK and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { CodeBlock } from "@components/CodeBlock";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { Devs } from "@utils/constants";
import { copyWithToast, sendMessage } from "@utils/discord";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import {
    Alerts, ChannelStore, Constants, GuildChannelStore, GuildStore, PermissionsBits, PermissionStore, RestAPI,
    SelectedChannelStore, showToast, SortedGuildStore, useEffect, UserStore, UserUtils, useState
} from "@webpack/common";

import type { McpTool } from "./native";

const Native = RustCordNative.pluginHelpers.DiscordMCP as PluginNative<typeof import("./native")>;
const logger = new Logger("DiscordMCP");
const TOKEN_KEY = "DiscordMCP_token";
const SEND_LIMIT = 5;
// Risk mode skips approval, so keep a limit that still stops a runaway AI from spamming
const RISK_SEND_LIMIT = 15;
const SEND_WINDOW_MS = 60_000;
const APPROVAL_TIMEOUT_MS = 120_000;

let token = "";
let status: { running: boolean; error?: string; } = { running: false };
const statusListeners = new Set<() => void>();
const recentSends: number[] = [];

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
    allowSending: {
        type: OptionType.BOOLEAN,
        description: "Let AI apps ask to send messages. You still approve every message in Discord",
        default: true,
        onChange: () => restart()
    },
    riskMode: {
        type: OptionType.BOOLEAN,
        description: "Risk mode: AI apps send messages without asking you first. Higher chance of your account getting flagged",
        default: false,
        onChange: (on: boolean) => on ? confirmRiskMode() : restart()
    },
    setup: {
        type: OptionType.COMPONENT,
        component: SetupPanel
    }
});

// ---------- tools ----------

const str = (description: string) => ({ type: "string", description });

const READ_TOOLS: McpTool[] = [
    {
        name: "whoami",
        title: "Who am I",
        description: "The Discord account RustCord is logged into.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true }
    },
    {
        name: "current_channel",
        title: "Current channel",
        description: "The channel the user currently has open in Discord.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true }
    },
    {
        name: "list_servers",
        title: "List servers",
        description: "All servers (guilds) the user is in, in their sidebar order.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true }
    },
    {
        name: "list_channels",
        title: "List channels",
        description: "Text channels in a server that the user can see.",
        inputSchema: { type: "object", properties: { server_id: str("Server id from list_servers") }, required: ["server_id"] },
        annotations: { readOnlyHint: true }
    },
    {
        name: "list_dms",
        title: "List DMs",
        description: "The user's direct messages and group DMs, most recent first.",
        inputSchema: { type: "object", properties: { limit: { type: "number", description: "Max results (default 30)" } } },
        annotations: { readOnlyHint: true }
    },
    {
        name: "read_messages",
        title: "Read messages",
        description: "Recent messages in a channel or DM, oldest first.",
        inputSchema: {
            type: "object",
            properties: {
                channel_id: str("Channel or DM id"),
                limit: { type: "number", description: "How many messages, 1-100 (default 25)" },
                before: str("Only messages before this message id, for paging back")
            },
            required: ["channel_id"]
        },
        annotations: { readOnlyHint: true }
    },
    {
        name: "search_messages",
        title: "Search messages",
        description: "Search a server or a DM for messages containing some text.",
        inputSchema: {
            type: "object",
            properties: {
                query: str("Text to search for"),
                server_id: str("Server to search in"),
                channel_id: str("Or: a DM / channel id to search in")
            },
            required: ["query"]
        },
        annotations: { readOnlyHint: true }
    },
    {
        name: "get_user",
        title: "Get user",
        description: "Basic info about a Discord user.",
        inputSchema: { type: "object", properties: { user_id: str("User id") }, required: ["user_id"] },
        annotations: { readOnlyHint: true }
    }
];

const sendTool = (): McpTool => ({
    name: "send_message",
    title: "Send message",
    description: settings.store.riskMode
        ? "Send a message as the user. It is sent straight away without asking them, so only send what they asked for. Returns whether it was sent."
        : "Ask to send a message as the user. The user sees an approval prompt in Discord and the message is only sent if they approve. " +
        "Returns whether it was sent.",
    inputSchema: {
        type: "object",
        properties: {
            channel_id: str("Channel or DM id"),
            content: str("Message text, up to 2000 characters"),
            reply_to_message_id: str("Optional message id to reply to")
        },
        required: ["channel_id", "content"]
    },
    annotations: { destructiveHint: false, openWorldHint: true }
});

const activeTools = () => settings.store.allowSending ? [...READ_TOOLS, sendTool()] : READ_TOOLS;

const sendLimit = () => settings.store.riskMode ? RISK_SEND_LIMIT : SEND_LIMIT;

function confirmRiskMode() {
    let decided = false;
    const decide = (on: boolean) => {
        if (decided) return;
        decided = true;
        if (on) {
            showToast({ text: "Risk mode on: AI apps can now send without asking", variant: "default" });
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
                    AI apps connected to RustCord will send messages <b>as you, without asking first</b>.
                    You'll only see a small notice after each one is sent.
                </Paragraph>
                <Paragraph>
                    Discord doesn't allow automating user accounts, so this makes it more likely your account gets
                    flagged or banned. RustCord still stops at {RISK_SEND_LIMIT} messages a minute.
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
        type: guild ? "channel" : ch.isGroupDM?.() ? "group_dm" : "dm"
    };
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
        author: m.author ? { id: m.author.id, name: m.author.global_name || m.author.username } : undefined,
        content: m.content,
        reply_to: m.message_reference?.message_id,
        attachments: m.attachments?.length ? m.attachments.map((a: any) => a.filename) : undefined,
        embeds: m.embeds?.length || undefined
    };
}

function sendAllowedByRateLimit() {
    const now = Date.now();
    while (recentSends.length && now - recentSends[0] > SEND_WINDOW_MS) recentSends.shift();
    return recentSends.length < sendLimit();
}

function askToSend(channelId: string, content: string, clientLabel: string) {
    return new Promise<boolean>(resolve => {
        let settled = false;
        const done = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
        };
        const where = describeChannel(channelId);
        const place = where.server ? `${where.name} in ${where.server.name}` : `your DM with ${where.name}`;

        Alerts.show({
            title: "An AI app wants to send a message",
            body: (
                <div>
                    <Paragraph className={Margins.bottom8}>
                        {clientLabel} wants to send this to <b>{place}</b>:
                    </Paragraph>
                    <CodeBlock lang="" content={content} />
                    <Paragraph className={Margins.top8}>It is only sent if you press Send.</Paragraph>
                </div>
            ),
            confirmText: "Send",
            cancelText: "Don't send",
            onConfirm: () => done(true),
            onCancel: () => done(false),
            onCloseCallback: () => done(false)
        });
        setTimeout(() => done(false), APPROVAL_TIMEOUT_MS);
    });
}

let lastClientName = "An AI app";

async function runTool(name: string, args: Record<string, any>) {
    switch (name) {
        case "whoami": {
            const me = UserStore.getCurrentUser();
            return text({ id: me.id, username: me.username, display_name: me.globalName ?? me.username });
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
            const guildId = String(args.server_id ?? "");
            if (!GuildStore.getGuild(guildId)) return fail("Unknown server id. Use list_servers first.");
            const selectable = GuildChannelStore.getChannels(guildId)?.SELECTABLE ?? [];
            return text(selectable
                .map(({ channel }) => channel)
                .filter(ch => PermissionStore.can(PermissionsBits.VIEW_CHANNEL, ch))
                .map(ch => ({ id: ch.id, name: `#${ch.name}`, topic: ch.topic || undefined })));
        }
        case "list_dms": {
            const limit = Math.min(Math.max(Number(args.limit) || 30, 1), 100);
            return text(ChannelStore.getSortedPrivateChannels().slice(0, limit).map(ch => describeChannel(ch.id)));
        }
        case "read_messages": {
            const channelId = String(args.channel_id ?? "");
            if (!canView(channelId)) return fail("You can't read that channel, or the id is wrong.");
            const limit = Math.min(Math.max(Number(args.limit) || 25, 1), 100);
            const res = await RestAPI.get({
                url: Constants.Endpoints.MESSAGES(channelId),
                query: { limit, ...(args.before ? { before: String(args.before) } : {}) },
                retries: 1
            });
            const messages = (res.body as any[]).map(formatMessage).reverse();
            return text({ channel: describeChannel(channelId), messages });
        }
        case "search_messages": {
            const query = String(args.query ?? "").trim();
            if (!query) return fail("Give some text to search for.");
            let url: string;
            if (args.server_id) {
                if (!GuildStore.getGuild(String(args.server_id))) return fail("Unknown server id.");
                url = `/guilds/${args.server_id}/messages/search`;
            } else if (args.channel_id) {
                if (!canView(String(args.channel_id))) return fail("You can't read that channel, or the id is wrong.");
                url = `/channels/${args.channel_id}/messages/search`;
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
        case "get_user": {
            const id = String(args.user_id ?? "");
            const user = UserStore.getUser(id) ?? await UserUtils.getUser(id).catch(() => null);
            if (!user) return fail("No user with that id.");
            return text({ id: user.id, username: user.username, display_name: user.globalName ?? user.username, bot: user.bot || undefined });
        }
        case "send_message": {
            if (!settings.store.allowSending) return fail("Sending is turned off in RustCord.");
            const channelId = String(args.channel_id ?? "");
            const content = String(args.content ?? "");
            const channel = ChannelStore.getChannel(channelId);
            if (!channel) return fail("Unknown channel id.");
            if (!content.trim()) return fail("The message is empty.");
            if (content.length > 2000) return fail("Messages can be at most 2000 characters.");
            if (channel.guild_id && !PermissionStore.can(PermissionsBits.SEND_MESSAGES, channel)) return fail("You can't send messages there.");
            if (!sendAllowedByRateLimit()) return fail(`Slow down: at most ${sendLimit()} messages a minute.`);

            const risky = settings.store.riskMode;
            if (!risky) {
                const approved = await askToSend(channelId, content, lastClientName);
                if (!approved) return text("The user did not approve this message, so it was not sent.");
            }

            recentSends.push(Date.now());
            const reply = args.reply_to_message_id
                ? { messageReference: { channel_id: channelId, guild_id: channel.guild_id, message_id: String(args.reply_to_message_id) } }
                : {};
            await sendMessage(channelId, { content }, true, reply as any);
            if (risky) {
                const where = describeChannel(channelId);
                showToast({ text: `${lastClientName} sent a message to ${where.name ?? "a channel"}`, variant: "default" });
            }
            return text("Sent.");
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
    const result = await Native.startServer(settings.store.port, token, activeTools());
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
    description: "Lets AI apps like Claude and Codex read your Discord over MCP. Any message they want to send needs your approval first",
    authors: [Devs.BallisticOK],
    settings,

    start,

    stop() {
        Native.stopServer();
        setStatus({ running: false });
    },

    // Called from the main process
    onClientConnected(name: string) {
        lastClientName = name || "An AI app";
        showToast({ text: `${lastClientName} connected to Discord through RustCord`, variant: "default" });
    },

    async callTool(name: string, args: Record<string, any>) {
        try {
            return await runTool(name, args ?? {});
        } catch (e: any) {
            logger.error(`Tool ${name} failed`, e);
            return fail(`Error: ${e?.body?.message ?? e?.message ?? String(e)}`);
        }
    }
});
