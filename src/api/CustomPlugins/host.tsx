/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addChatBarButton, ChatBarButton, removeChatBarButton } from "@api/ChatButtons";
import { ApplicationCommandInputType, ApplicationCommandOptionType, registerCommand, sendBotMessage, unregisterCommand } from "@api/Commands";
import { addContextMenuPatch, NavContextMenuPatchCallback, removeContextMenuPatch } from "@api/ContextMenu";
import * as DataStore from "@api/DataStore";
import { addMessageAccessory, removeMessageAccessory } from "@api/MessageAccessories";
import { addMessagePreSendListener, MessageSendListener, removeMessagePreSendListener } from "@api/MessageEvents";
import { addMessagePopoverButton, removeMessagePopoverButton } from "@api/MessagePopover";
import { showNotification } from "@api/Notifications";
import { Settings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { Channel, Guild, Message, User } from "@rustcord/discord-types";
import { setDynamicStyle } from "@utils/css";
import { copyWithToast, sendMessage } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { ChannelStore, closeModal, FluxDispatcher, GuildStore, Menu, MessageStore, Modal, NavigationRouter, openModal, SelectedChannelStore, showToast, useEffect, UserStore, useState } from "@webpack/common";

import { CustomPluginMeta } from "./meta";
import { renderTree, UINode } from "./SafeRender";
import { createSandbox, Sandbox } from "./sandbox";

type Cb = { __cb: string; };
const isCb = (v: any): v is Cb => v != null && typeof v === "object" && typeof v.__cb === "string";

const str = (v: unknown, max = 4000) => typeof v === "string" ? v.slice(0, max) : "";
const id = (v: unknown) => typeof v === "string" && /^\d{1,25}$/.test(v) ? v : null;

// Only these fields ever reach a plugin. Notably no email, phone, tokens or private settings
export const sanitizeUser = (u?: User | null) => u && {
    id: u.id,
    username: u.username,
    globalName: u.globalName ?? null,
    bot: !!u.bot,
    avatarUrl: u.getAvatarURL?.(undefined, 128) ?? null
};

export const sanitizeChannel = (c?: Channel | null) => c && {
    id: c.id,
    name: c.name ?? null,
    type: c.type,
    guildId: c.guild_id ?? null,
    topic: c.topic ?? null
};

export const sanitizeGuild = (g?: Guild | null) => g && {
    id: g.id,
    name: g.name,
    iconUrl: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : null
};

export const sanitizeMessage = (m?: Message | null) => m && {
    id: m.id,
    channelId: m.channel_id,
    guildId: ChannelStore.getChannel(m.channel_id)?.guild_id ?? null,
    content: m.content ?? "",
    timestamp: new Date(m.timestamp as any).toISOString(),
    editedTimestamp: m.editedTimestamp ? new Date(m.editedTimestamp as any).toISOString() : null,
    author: sanitizeUser(m.author),
    attachments: (m.attachments ?? []).map(a => ({ url: a.url, filename: a.filename, contentType: a.content_type ?? null, size: a.size })),
    replyToId: m.messageReference?.message_id ?? null
};

export type PluginStatus = "running" | "stopped" | "error";

export interface SettingDef {
    key: string;
    type: "boolean" | "string" | "number" | "select";
    label: string;
    description?: string;
    default?: unknown;
    options?: { label: string; value: string | number; }[];
}

export interface PluginInstance {
    fileName: string;
    meta: CustomPluginMeta;
    status: PluginStatus;
    error?: string;
    settingsSchema: SettingDef[];
    logs: { level: string; text: string; }[];
    stop(): Promise<void>;
    emit(name: string, payload: unknown): void;
}

const MAX_LOGS = 200;
const SEND_LIMIT = 5;
const SEND_WINDOW = 10_000;

/** Starts one plugin in its sandbox. `onChange` is called whenever status, logs or settings schema change */
export async function startInstance(fileName: string, meta: CustomPluginMeta, code: string, onChange: () => void): Promise<PluginInstance> {
    const logger = new Logger(`Plugin ${meta.name}`, "#a78bfa");
    const config = Settings.customPlugins.plugins[fileName];
    const granted = new Set(config?.granted ?? []);
    const hosts = config?.hosts ?? [];
    const dataKey = `RustCord_customPlugin_${fileName}`;

    const cleanups = new Map<string, () => void>();
    const subscriptions = new Set<string>();
    const pendingInvokes = new Map<number, { resolve(v: unknown): void; reject(e: Error): void; }>();
    const sentTimestamps: number[] = [];
    let invokeSeq = 0;
    let uiSeq = 0;
    let lastPong = Date.now();
    let started = false;
    let sandbox: Sandbox | undefined;

    const instance: PluginInstance = {
        fileName,
        meta,
        status: "stopped",
        settingsSchema: [],
        logs: [],
        stop,
        emit(name, payload) {
            if (subscriptions.has(name)) sandbox?.port.postMessage({ t: "event", name, payload });
        }
    };

    function log(level: string, text: string) {
        instance.logs.push({ level, text });
        if (instance.logs.length > MAX_LOGS) instance.logs.shift();
        (logger as any)[level === "warn" ? "warn" : level === "error" ? "error" : "info"](text);
        onChange();
    }

    function fail(error: string) {
        instance.status = "error";
        instance.error = error;
        log("error", error);
        teardown();
    }

    /** Runs a function the plugin passed us, with a time limit */
    function invoke<T = unknown>(cb: Cb | string, args: unknown[] = [], timeout = 10_000): Promise<T> {
        if (!sandbox) return Promise.reject(new Error("Plugin isn't running"));
        const invokeId = ++invokeSeq;
        sandbox.port.postMessage({ t: "invoke", id: invokeId, cb: typeof cb === "string" ? cb : cb.__cb, args });
        return new Promise<T>((resolve, reject) => {
            pendingInvokes.set(invokeId, { resolve: resolve as any, reject });
            setTimeout(() => {
                if (pendingInvokes.delete(invokeId)) reject(new Error("The plugin took too long to respond"));
            }, timeout);
        });
    }

    const fireAndForget = (cb: Cb, args: unknown[]) => void invoke(cb, args).catch(e => log("error", String(e)));

    function addCleanup(fn: () => void) {
        const uiId = `ui${++uiSeq}`;
        cleanups.set(uiId, fn);
        return uiId;
    }

    function requireCb(v: unknown, name: string): Cb {
        if (!isCb(v)) throw new Error(`${name} must be a function`);
        return v;
    }

    function renderIcon(icon: unknown) {
        // SVG path data or a short text/emoji label; nothing else is drawn
        const text = str(icon, 400);
        if (/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(text) && text.length > 8) {
            return () => <svg width={20} height={20} viewBox="0 0 24 24"><path fill="currentColor" d={text} /></svg>;
        }
        return () => <span style={{ fontSize: 16, lineHeight: "20px" }}>{[...text].slice(0, 2).join("") || "🧩"}</span>;
    }

    const handlers: Record<string, [permission: string | null, fn: (...args: any[]) => unknown]> = {
        "events.subscribe": [null, (name: string) => {
            const needs: Record<string, string> = {
                messageCreate: "messages.read",
                messageUpdate: "messages.read",
                messageDelete: "messages.read",
                channelSelect: "channels.read",
                settingsChange: ""
            };
            if (!(name in needs)) throw new Error(`Unknown event ${name}`);
            if (needs[name] && !granted.has(needs[name])) throw new Error(`The "${needs[name]}" permission is needed for ${name}`);
            subscriptions.add(name);
        }],

        "data.get": [null, async (key: string) => (await DataStore.get(dataKey))?.[str(key, 200)]],
        "data.set": [null, (key: string, value: unknown) => DataStore.update(dataKey, (data = {}) => ({ ...data, [str(key, 200)]: value }))],
        "data.delete": [null, (key: string) => DataStore.update(dataKey, (data = {}) => {
            delete data[str(key, 200)];
            return data;
        })],

        "settings.define": [null, (schema: SettingDef[]) => {
            if (!Array.isArray(schema)) throw new Error("Settings must be an array");
            instance.settingsSchema = schema.slice(0, 50).filter(s => s && typeof s.key === "string").map(s => ({
                key: str(s.key, 100),
                type: ["boolean", "string", "number", "select"].includes(s.type) ? s.type : "string",
                label: str(s.label, 200) || s.key,
                description: str(s.description, 500),
                default: s.default,
                options: Array.isArray(s.options) ? s.options.slice(0, 100).map(o => ({ label: str(o?.label, 200), value: typeof o?.value === "number" ? o.value : str(o?.value, 200) })) : undefined
            }));
            onChange();
        }],
        "settings.get": [null, () => getSettingValues(instance)],

        "ui.toast": [null, (text: string, type?: string) => showToast({ text: str(text, 300), variant: type === "error" ? "critical" : type === "success" ? "success" : "info" } as any)],
        "ui.notify": ["notifications", (o: any) => showNotification({ title: str(o?.title, 200) || meta.name, body: str(o?.body, 1000) })],
        "ui.openModal": ["ui.modals", (o: any) => {
            const actions = Array.isArray(o?.actions) ? o.actions.slice(0, 4) : [];
            const key = openModal(props => (
                <ErrorBoundary>
                    <Modal
                        {...props}
                        title={str(o?.title, 200) || meta.name}
                        size={o?.size === "lg" ? "lg" : "md"}
                        actions={actions.map((a: any) => ({
                            text: str(a?.text, 50),
                            variant: a?.variant === "secondary" ? "secondary" : "primary",
                            onClick: () => isCb(a?.onClick) ? fireAndForget(a.onClick, []) : props.onClose()
                        }))}
                    >
                        <div className="vc-cp-modal">{renderTree(o?.content as UINode, fireAndForgetById)}</div>
                    </Modal>
                </ErrorBoundary>
            ));
            const uiId = addCleanup(() => closeModal(key));
            return uiId;
        }],
        "ui.closeModal": ["ui.modals", (uiId: string) => runCleanup(uiId)],
        "ui.remove": [null, (uiId: string) => runCleanup(uiId)],

        "ui.addChatBarButton": ["ui.buttons", (o: any) => {
            const onClick = requireCb(o?.onClick, "onClick");
            const Icon = renderIcon(o?.icon);
            const key = `CustomPlugin:${fileName}:${uiSeq + 1}`;
            addChatBarButton(key, ({ channel, isMainChat }) => isMainChat
                ? <ChatBarButton tooltip={str(o?.tooltip, 100) || meta.name} onClick={() => fireAndForget(onClick, [{ channelId: channel.id }])}><Icon /></ChatBarButton>
                : null, Icon);
            return addCleanup(() => removeChatBarButton(key));
        }],
        "ui.addMessageButton": ["ui.buttons", (o: any) => {
            const onClick = requireCb(o?.onClick, "onClick");
            const Icon = renderIcon(o?.icon);
            const key = `CustomPlugin:${fileName}:${uiSeq + 1}`;
            const needsContent = granted.has("messages.read");
            addMessagePopoverButton(key, msg => ({
                label: str(o?.label, 100) || meta.name,
                icon: Icon,
                message: msg,
                channel: ChannelStore.getChannel(msg.channel_id),
                // Without messages.read the plugin only learns which message was clicked, not what it says
                onClick: () => fireAndForget(onClick, [needsContent ? sanitizeMessage(msg) : { id: msg.id, channelId: msg.channel_id }])
            }), Icon);
            return addCleanup(() => removeMessagePopoverButton(key));
        }],
        "ui.addContextMenuItem": ["ui.buttons", (o: any) => {
            const onClick = requireCb(o?.onClick, "onClick");
            const menus: Record<string, string> = { message: "message", user: "user-context", channel: "channel-context", guild: "guild-context" };
            const navId = menus[o?.menu];
            if (!navId) throw new Error("menu must be one of message, user, channel, guild");
            const itemId = `vc-cp-${fileName}-${uiSeq + 1}`.replace(/[^\w-]/g, "-");

            const patch: NavContextMenuPatchCallback = (children, props) => {
                const target = o.menu === "message"
                    ? granted.has("messages.read") ? sanitizeMessage(props?.message) : props?.message && { id: props.message.id, channelId: props.message.channel_id }
                    : o.menu === "user" ? { id: props?.user?.id }
                        : o.menu === "channel" ? { id: props?.channel?.id }
                            : { id: props?.guild?.id };
                if (!target?.id) return;
                children.push(<Menu.MenuItem id={itemId} label={str(o?.label, 100) || meta.name} action={() => fireAndForget(onClick, [target])} />);
            };
            addContextMenuPatch(navId, patch);
            return addCleanup(() => removeContextMenuPatch(navId, patch));
        }],
        "ui.addMessageAccessory": ["ui.messages", (render: unknown) => {
            const cb = requireCb(render, "render");
            const key = `CustomPlugin:${fileName}:${uiSeq + 1}`;
            const cache = new Map<string, UINode>();

            const Accessory = ErrorBoundary.wrap(({ message }: { message: Message; }) => {
                const cacheKey = `${message.id}:${message.editedTimestamp ?? ""}`;
                const [tree, setTree] = useState<UINode>(cache.get(cacheKey));
                useEffect(() => {
                    if (cache.has(cacheKey)) return;
                    let alive = true;
                    invoke<UINode>(cb, [sanitizeMessage(message)], 2000).then(result => {
                        if (cache.size > 500) cache.delete(cache.keys().next().value!);
                        cache.set(cacheKey, result);
                        if (alive) setTree(result);
                    }).catch(() => { });
                    return () => { alive = false; };
                }, [cacheKey]);
                return tree ? <div className="vc-cp-accessory">{renderTree(tree, fireAndForgetById)}</div> : null;
            }, { noop: true });

            addMessageAccessory(key, props => <Accessory message={props.message} />);
            return addCleanup(() => removeMessageAccessory(key));
        }],

        "styles.set": ["styles", (css: string) => setDynamicStyle(`vc-cp-style-${fileName}`, str(css, 500_000) || null)],

        "commands.register": ["commands", (o: any) => {
            const execute = requireCb(o?.execute, "execute");
            const name = str(o?.name, 32).toLowerCase();
            if (!/^[\w-]{1,32}$/.test(name)) throw new Error("Command names can only use letters, numbers, - and _");
            const types: Record<string, ApplicationCommandOptionType> = {
                string: ApplicationCommandOptionType.STRING,
                number: ApplicationCommandOptionType.NUMBER,
                integer: ApplicationCommandOptionType.INTEGER,
                boolean: ApplicationCommandOptionType.BOOLEAN,
                user: ApplicationCommandOptionType.USER,
                channel: ApplicationCommandOptionType.CHANNEL
            };

            registerCommand({
                name,
                description: str(o?.description, 100) || `From ${meta.name}`,
                inputType: ApplicationCommandInputType.BUILT_IN,
                options: (Array.isArray(o?.options) ? o.options.slice(0, 10) : []).map((opt: any) => ({
                    name: str(opt?.name, 32).toLowerCase(),
                    description: str(opt?.description, 100) || str(opt?.name, 32),
                    type: types[opt?.type] ?? ApplicationCommandOptionType.STRING,
                    required: !!opt?.required
                })),
                async execute(args, ctx) {
                    const options = Object.fromEntries(args.map(a => [a.name, a.value]));
                    try {
                        const result: any = await invoke(execute, [{ options, channelId: ctx.channel.id, guildId: ctx.guild?.id ?? null }]);
                        if (typeof result?.send === "string") {
                            if (!granted.has("messages.send")) throw new Error(`${meta.name} doesn't have permission to send messages`);
                            checkSendRate();
                            sendMessage(ctx.channel.id, { content: result.send.slice(0, 2000) });
                        } else if (typeof result?.reply === "string") {
                            sendBotMessage(ctx.channel.id, { content: result.reply.slice(0, 2000) });
                        }
                    } catch (e) {
                        sendBotMessage(ctx.channel.id, { content: `${meta.name}: ${String(e).slice(0, 500)}` });
                    }
                }
            }, `CustomPlugin:${meta.name}`);
            cleanups.set(`command:${name}`, () => unregisterCommand(name));
            return `command:${name}`;
        }],
        "commands.unregister": ["commands", (name: string) => runCleanup(`command:${str(name, 32).toLowerCase()}`)],

        "messages.getRecent": ["messages.read", (channelId: string, limit = 50) => {
            const cid = id(channelId);
            if (!cid) throw new Error("Invalid channel id");
            const messages: Message[] = MessageStore.getMessages(cid)?._array ?? [];
            return messages.slice(-Math.min(Math.max(Number(limit) || 50, 1), 100)).map(sanitizeMessage);
        }],
        "messages.send": ["messages.send", (channelId: string, content: string) => {
            const cid = id(channelId);
            if (!cid || !ChannelStore.getChannel(cid)) throw new Error("Invalid channel id");
            const text = str(content, 2000);
            if (!text.trim()) throw new Error("Message is empty");
            checkSendRate();
            return sendMessage(cid, { content: text }).then(() => undefined);
        }],
        "messages.onBeforeSend": ["messages.intercept", (fn: unknown) => {
            const cb = requireCb(fn, "onBeforeSend");
            const listener: MessageSendListener = async (channelId, message) => {
                try {
                    const result: any = await invoke(cb, [{ channelId, content: message.content }], 1500);
                    if (result?.cancel === true) return { cancel: true };
                    if (typeof result?.content === "string") message.content = result.content.slice(0, 4000);
                } catch (e) {
                    log("warn", `onBeforeSend skipped: ${e}`);
                }
            };
            addMessagePreSendListener(listener);
            return addCleanup(() => removeMessagePreSendListener(listener));
        }],

        "users.me": ["users.read", () => sanitizeUser(UserStore.getCurrentUser())],
        "users.get": ["users.read", (userId: string) => sanitizeUser(UserStore.getUser(id(userId) ?? ""))],
        "channels.current": ["channels.read", () => sanitizeChannel(ChannelStore.getChannel(SelectedChannelStore.getChannelId()))],
        "channels.get": ["channels.read", (channelId: string) => sanitizeChannel(ChannelStore.getChannel(id(channelId) ?? ""))],
        "guilds.get": ["channels.read", (guildId: string) => sanitizeGuild(GuildStore.getGuild(id(guildId) ?? ""))],

        "net.fetch": ["network", (url: string, o: any) => RustCordNative.customPlugins.fetch({
            url: str(url, 4000),
            method: str(o?.method, 10) || "GET",
            headers: o?.headers && typeof o.headers === "object"
                ? Object.fromEntries(Object.entries(o.headers).filter(([, v]) => typeof v === "string").slice(0, 30)) as Record<string, string>
                : undefined,
            body: typeof o?.body === "string" ? o.body.slice(0, 1_000_000) : undefined
        }, hosts)],

        "clipboard.copy": [null, (text: string) => copyWithToast(str(text, 100_000), `Copied by ${meta.name}`)],
        "navigate": [null, (channelId: string, messageId?: string) => {
            const channel = ChannelStore.getChannel(id(channelId) ?? "");
            if (!channel) throw new Error("Unknown channel");
            const mid = id(messageId);
            NavigationRouter.transitionTo(`/channels/${channel.guild_id ?? "@me"}/${channel.id}${mid ? `/${mid}` : ""}`);
        }]
    };

    function checkSendRate() {
        const now = Date.now();
        while (sentTimestamps.length && now - sentTimestamps[0] > SEND_WINDOW) sentTimestamps.shift();
        // Stops plugins from spamming, which would get the account flagged
        if (sentTimestamps.length >= SEND_LIMIT) throw new Error(`Slow down: plugins can send at most ${SEND_LIMIT} messages every ${SEND_WINDOW / 1000} seconds`);
        sentTimestamps.push(now);
    }

    function fireAndForgetById(cb: string, args: unknown[]) {
        fireAndForget({ __cb: cb }, args);
    }

    function runCleanup(uiId: string) {
        const fn = cleanups.get(str(uiId, 100));
        cleanups.delete(str(uiId, 100));
        fn?.();
    }

    async function onMessage(data: any) {
        if (!data || typeof data !== "object") return;
        switch (data.t) {
            case "call": {
                const handler = handlers[data.method];
                try {
                    if (!handler) throw new Error(`Unknown API ${data.method}`);
                    const [permission, fn] = handler;
                    if (permission && !granted.has(permission)) throw new Error(`${meta.name} needs the "${permission}" permission for RC.${data.method}()`);
                    const value = await fn(...(Array.isArray(data.args) ? data.args : []));
                    sandbox?.port.postMessage({ t: "result", id: data.id, ok: true, value: value === undefined ? undefined : JSON.parse(JSON.stringify(value)) });
                } catch (e) {
                    sandbox?.port.postMessage({ t: "result", id: data.id, ok: false, error: e instanceof Error ? e.message : String(e) });
                }
                break;
            }
            case "invokeResult": {
                const p = pendingInvokes.get(data.id);
                if (!p) return;
                pendingInvokes.delete(data.id);
                data.ok ? p.resolve(data.value) : p.reject(new Error(data.error));
                break;
            }
            case "log":
                log(String(data.level), (Array.isArray(data.args) ? data.args : []).map(String).join(" ").slice(0, 5000));
                break;
            case "pong":
                lastPong = Date.now();
                break;
            case "started":
                started = true;
                instance.status = "running";
                onChange();
                break;
            case "startError":
                fail(`Failed to start: ${data.error}`);
                break;
        }
    }

    const watchdog = setInterval(() => {
        if (Date.now() - lastPong > 30_000) return fail("Stopped because it stopped responding (maybe an endless loop)");
        sandbox?.port.postMessage({ t: "ping" });
    }, 10_000);

    function teardown() {
        clearInterval(watchdog);
        for (const fn of cleanups.values()) {
            try {
                fn();
            } catch (e) {
                logger.error("Cleanup failed", e);
            }
        }
        cleanups.clear();
        subscriptions.clear();
        setDynamicStyle(`vc-cp-style-${fileName}`, null);
        for (const p of pendingInvokes.values()) p.reject(new Error("Plugin stopped"));
        pendingInvokes.clear();
        sandbox?.destroy();
        sandbox = undefined;
        onChange();
    }

    async function stop() {
        if (sandbox && started) {
            sandbox.port.postMessage({ t: "stop" });
            // Give stop() a moment to finish, but never wait on a misbehaving plugin
            await new Promise(r => setTimeout(r, 300));
        }
        if (instance.status !== "error") instance.status = "stopped";
        teardown();
    }

    try {
        sandbox = await createSandbox(onMessage);
        sandbox.port.postMessage({ t: "start", code, fileName });
    } catch (e) {
        fail(String(e instanceof Error ? e.message : e));
    }

    return instance;
}

export function getSettingValues(instance: PluginInstance) {
    const stored = Settings.customPlugins.plugins[instance.fileName]?.settings ?? {};
    return Object.fromEntries(instance.settingsSchema.map(s => [s.key, s.key in stored ? stored[s.key] : s.default ?? null]));
}

export function subscribeFluxForInstances(getInstances: () => Iterable<PluginInstance>) {
    const forward = (name: string, map: (e: any) => unknown) => (e: any) => {
        let payload: unknown;
        for (const inst of getInstances()) {
            if (inst.status !== "running") continue;
            payload ??= map(e);
            if (payload) inst.emit(name, payload);
        }
    };

    const listeners = {
        MESSAGE_CREATE: forward("messageCreate", e => !e.optimistic && sanitizeMessage(e.message)),
        MESSAGE_UPDATE: forward("messageUpdate", e => e.message?.id && sanitizeMessage(MessageStore.getMessage(e.message.channel_id, e.message.id))),
        MESSAGE_DELETE: forward("messageDelete", e => ({ id: e.id, channelId: e.channelId })),
        CHANNEL_SELECT: forward("channelSelect", e => ({ channelId: e.channelId ?? null, guildId: e.guildId ?? null }))
    };

    for (const [event, fn] of Object.entries(listeners)) FluxDispatcher.subscribe(event as any, fn);
    return () => {
        for (const [event, fn] of Object.entries(listeners)) FluxDispatcher.unsubscribe(event as any, fn);
    };
}
