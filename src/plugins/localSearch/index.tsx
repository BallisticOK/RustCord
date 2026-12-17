/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Paragraph } from "@components/Paragraph";
import { EmptyState, SearchField, SettingRow } from "@components/settings";
import { RenderModalProps } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { classNameFactory } from "@utils/css";
import { confirmAction } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { pluralise } from "@utils/misc";
import { escapeRegExp, getEmbedText } from "@utils/text";
import definePlugin, { OptionType } from "@utils/types";
import { findComponentByCodeLazy } from "@webpack";
import {
    ChannelStore, GuildStore, MessageStore, Modal, NavigationRouter, openModal, RelationshipStore, Select, SelectedChannelStore, showToast,
    Timestamp, useMemo, UserStore, useState
} from "@webpack/common";

import { add, deleteSaved, Entry, parseQuery, remove, removeWhere, Scope, search, size, startSaving, unload } from "./searchIndex";

const cl = classNameFactory("vc-local-search-");
const logger = new Logger("LocalSearch");
const MAX_TEXT_LENGTH = 4000;
const EXCERPT_LEAD = 80;
const HeaderBarIcon = findComponentByCodeLazy(".HEADER_BAR_BADGE_BOTTOM,", 'position:"bottom"');

const settings = definePluginSettings({
    keep: {
        type: OptionType.BOOLEAN,
        description: "Keep messages searchable after a restart. This saves a copy of every message you see on this computer, without encryption",
        default: false,
        onChange: onKeepChanged
    },
    forget: {
        type: OptionType.COMPONENT,
        component: ForgetSetting
    }
});

function ForgetSetting() {
    async function forget() {
        const confirmed = await confirmAction({
            title: "Forget everything?",
            subtitle: "Local search starts empty again. Nothing on Discord is deleted.",
            confirmText: "Forget",
            cancelText: "Cancel"
        });
        if (!confirmed) return;

        await deleteSaved(UserStore.getCurrentUser().id);
        await unload();
        if (settings.store.keep) await startSaving(UserStore.getCurrentUser().id);
        showToast({ text: "Local search is empty again", variant: "success" });
    }

    return (
        <SettingRow title="Forget messages" description="Empties local search for this account, including what's saved on this computer">
            <Button size="small" variant="dangerSecondary" onClick={forget}>Forget</Button>
        </SettingRow>
    );
}

async function onKeepChanged(keep: boolean) {
    const { id } = UserStore.getCurrentUser();
    await (keep ? startSaving(id) : deleteSaved(id));
}

function readableContent({ content, mentions, embeds }: any): string {
    return [content, ...(embeds ?? []).flatMap(getEmbedText)]
        .filter(Boolean)
        .join("\n")
        .slice(0, MAX_TEXT_LENGTH)
        .replace(/<@!?(\d+)>/g, (raw: string, id: string) => {
            const user = mentions?.find((u: any) => u.id === id) ?? UserStore.getUser(id);
            return user ? `@${user.global_name || user.globalName || user.username}` : raw;
        })
        .replace(/<#(\d+)>/g, (raw: string, id: string) => ChannelStore.getChannel(id) ? `#${ChannelStore.getChannel(id).name}` : raw)
        .replace(/<a?(:\w+:)\d+>/g, "$1");
}

function toEntry(message: any, guildId?: string | null): Entry | null {
    // Some updates only carry what changed, which isn't enough to index
    if (!message?.id || !message.author || typeof message.content !== "string") return null;
    const content = readableContent(message);
    if (!content) return null;

    return {
        id: message.id,
        channelId: message.channel_id,
        guildId: guildId ?? ChannelStore.getChannel(message.channel_id)?.guild_id ?? null,
        author: message.author.global_name || message.author.globalName || message.author.username,
        content,
        time: Number(new Date(message.timestamp))
    };
}

const addMessages = (messages: any[]) => add(messages.map(m => toEntry(m)).filter(e => e !== null));

type Where = "channel" | "server" | "everywhere";

function describePlace({ channelId, guildId }: Entry) {
    const channel = ChannelStore.getChannel(channelId);
    if (guildId) return `#${channel?.name ?? "unknown"} in ${GuildStore.getGuild(guildId)?.name ?? "a server"}`;

    const user = UserStore.getUser(channel?.recipients?.[0]!);
    return channel?.name || (user && (RelationshipStore.getNickname(user.id) || user.globalName || user.username)) || "Direct message";
}

/** Starts long messages shortly before the first match, so the match is always visible */
function excerpt(text: string, words: string[]) {
    const lower = text.toLowerCase();
    const start = Math.min(...words.map(w => lower.indexOf(w)).filter(i => i >= 0)) - EXCERPT_LEAD;
    return Number.isFinite(start) && start > 0 ? `…${text.slice(start)}` : text;
}

function Highlighted({ text, words }: { text: string; words: string[]; }) {
    if (!words.length) return text;
    const pattern = new RegExp(`(${words.map(escapeRegExp).join("|")})`, "gi");
    // Splitting on a group puts every match at an odd position
    return text.split(pattern).map((part, i) => i % 2 ? <mark key={i}>{part}</mark> : part);
}

function SearchModal({ channelId, ...modalProps }: RenderModalProps & { channelId: string; }) {
    const guildId = ChannelStore.getChannel(channelId)?.guild_id ?? null;
    const [query, setQuery] = useState("");
    const [where, setWhere] = useState<Where>("channel");

    const { results, total } = useMemo(() => {
        const scopes: Record<Where, Scope> = { channel: { channelId }, server: { guildId }, everywhere: {} };
        return search(query, scopes[where]);
    }, [query, where]);
    const { words } = parseQuery(query);

    function jump({ id, channelId, guildId }: Entry) {
        modalProps.onClose();
        NavigationRouter.transitionTo(`/channels/${guildId ?? "@me"}/${channelId}/${id}`);
    }

    function renderResults() {
        if (!query.trim()) {
            return (
                <EmptyState title={`${pluralise(size(), "message")} ready to search`}>
                    <Paragraph>These are the messages RustCord has seen on this computer. For older ones, use Discord's own search.</Paragraph>
                </EmptyState>
            );
        }
        if (!results.length) {
            return <EmptyState title="Nothing found"><Paragraph>Try fewer words, or look everywhere.</Paragraph></EmptyState>;
        }

        return (
            <ul className={cl("results")}>
                {results.map(entry => (
                    <li key={entry.id}>
                        <button type="button" className={cl("result")} onClick={() => jump(entry)}>
                            <span className={cl("meta")}>
                                <strong>{entry.author}</strong> {describePlace(entry)} · <Timestamp timestamp={new Date(entry.time)} isInline />
                            </span>
                            <span className={cl("content")}><Highlighted text={excerpt(entry.content, words)} words={words} /></span>
                        </button>
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <Modal {...modalProps} size="lg" title="Local search" subtitle={'Words in "quotes" stay together, and from:name finds one person'}>
            <div className={cl("body")}>
                <SearchField label="Search messages" value={query} onChange={setQuery} autoFocus />
                <Select
                    options={[
                        { label: "In this channel", value: "channel", default: true },
                        { label: guildId ? "In this server" : "In all direct messages", value: "server" },
                        { label: "Everywhere", value: "everywhere" }
                    ]}
                    serialize={String}
                    select={setWhere}
                    isSelected={v => v === where}
                    closeOnSelect
                />
                <Paragraph size="sm" className={cl("count")} role="status">
                    {total > results.length ? `Showing the newest ${results.length} of ${total}` : total ? pluralise(total, "result") : ""}
                </Paragraph>
                {renderResults()}
            </div>
        </Modal>
    );
}

function openSearch(channelId = SelectedChannelStore.getChannelId()) {
    openModal(props => (
        <ErrorBoundary>
            <SearchModal {...props} channelId={channelId} />
        </ErrorBoundary>
    ));
}

function SearchIcon() {
    return (
        <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <circle cx={10} cy={10} r={6} />
            <path d="m14.5 14.5 5 5M11 6.5 8.5 10H12l-2.5 3.5" />
        </svg>
    );
}

async function load() {
    const user = UserStore.getCurrentUser();
    if (user && settings.store.keep) await startSaving(user.id);
}

export default definePlugin({
    name: "LocalSearch",
    description: "Adds a button to every channel that searches the messages you've already seen, with results as you type",
    tags: ["Chat", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    patches: [
        {
            find: "toolbar:function(){if(null==",
            replacement: {
                match: /(toolbar:function\(\)\{if\(null==(\i)\)return null;let \i=null!=(\i)&&.{0,60}?children:\[)\2,/,
                replace: "$1$2,$self.renderButton($3),"
            }
        }
    ],

    async start() {
        await load().catch(e => logger.error("Couldn't load saved messages", e));
        const channelId = SelectedChannelStore.getChannelId();
        if (channelId) addMessages(MessageStore.getMessages(channelId)._array);
    },

    stop: unload,

    flux: {
        LOAD_MESSAGES_SUCCESS: ({ messages }) => addMessages(messages),
        MESSAGE_CREATE: ({ message, optimistic }) => { if (!optimistic) addMessages([message]); },
        // Edits, and link previews that load after the message
        MESSAGE_UPDATE: ({ message }) => addMessages([message]),
        MESSAGE_DELETE: ({ id }) => remove(id),
        MESSAGE_DELETE_BULK: ({ ids }) => ids.forEach(remove),
        CHANNEL_DELETE: ({ channel }) => removeWhere(e => e.channelId === channel.id),
        GUILD_DELETE: ({ guild }) => { if (!guild.unavailable) removeWhere(e => e.guildId === guild.id); },
        LOGOUT: unload,
        CONNECTION_OPEN: load
    },

    toolboxActions: {
        "Local search": () => openSearch()
    },

    renderButton(channelId: string | null | undefined) {
        if (!channelId) return null;
        return (
            <ErrorBoundary noop key="vc-local-search">
                <HeaderBarIcon tooltip="Local search" icon={SearchIcon} onClick={() => openSearch(channelId)} />
            </ErrorBoundary>
        );
    }
});
