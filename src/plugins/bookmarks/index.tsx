/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { ApplicationCommandInputType } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { TextButton } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Paragraph } from "@components/Paragraph";
import { Message, RenderModalProps } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import definePlugin, { IconComponent, OptionType } from "@utils/types";
import { ChannelStore, GuildStore, Modal, NavigationRouter, openModal, showToast, TextInput, useState } from "@webpack/common";

interface Bookmark {
    messageId: string;
    channelId: string;
    guildId?: string;
    author: string;
    content: string;
    timestamp: number;
    savedAt: number;
    folder: string;
}

// Stored in plugin settings rather than DataStore so Cloud settings sync carries bookmarks between devices
const settings = definePluginSettings({
    showChatBarButton: {
        type: OptionType.BOOLEAN,
        description: "Show a button in the chat bar that opens your bookmarks",
        default: true
    },
    bookmarks: {
        type: OptionType.CUSTOM,
        default: [] as Bookmark[]
    }
});

const BookmarkIcon: IconComponent = ({ height = 20, width = 20, className }) => (
    <svg width={width} height={height} viewBox="0 0 24 24" className={className}>
        <path fill="currentColor" d="M6 2h12a1 1 0 0 1 1 1v18.2a.5.5 0 0 1-.8.4L12 17l-6.2 4.6a.5.5 0 0 1-.8-.4V3a1 1 0 0 1 1-1Z" />
    </svg>
);

const isBookmarked = (messageId: string) => settings.store.bookmarks.some(b => b.messageId === messageId);

function toggleBookmark(msg: Message) {
    if (isBookmarked(msg.id)) {
        settings.store.bookmarks = settings.store.bookmarks.filter(b => b.messageId !== msg.id);
        showToast({ text: "Bookmark removed", variant: "success" });
        return;
    }

    const channel = ChannelStore.getChannel(msg.channel_id);
    settings.store.bookmarks = [...settings.store.bookmarks, {
        messageId: msg.id,
        channelId: msg.channel_id,
        guildId: channel?.guild_id ?? undefined,
        author: msg.author.globalName ?? msg.author.username,
        content: msg.content || (msg.attachments.length ? `[${msg.attachments.length} attachment(s)]` : "[embed]"),
        timestamp: new Date(msg.timestamp as any).getTime(),
        savedAt: Date.now(),
        folder: "Saved"
    }];
    showToast({ text: "Message bookmarked", variant: "success" });
}

// For messages that aren't in Discord's message store, e.g. ones fetched by DiscordMCP
export function saveBookmark(b: Omit<Bookmark, "savedAt" | "folder"> & { folder?: string; }) {
    if (isBookmarked(b.messageId)) return false;
    settings.store.bookmarks = [...settings.store.bookmarks, { folder: "Saved", ...b, savedAt: Date.now() }];
    return true;
}

export const listBookmarks = () => settings.store.bookmarks;

function locationOf(b: Bookmark) {
    const channel = ChannelStore.getChannel(b.channelId);
    if (!b.guildId) return channel?.name || "Direct message";
    return `${GuildStore.getGuild(b.guildId)?.name ?? "Unknown server"} › #${channel?.name ?? "unknown"}`;
}

function BookmarkRow({ bookmark, close }: { bookmark: Bookmark; close(): void; }) {
    const [folder, setFolder] = useState(bookmark.folder);

    function update(patch: Partial<Bookmark>) {
        settings.store.bookmarks = settings.store.bookmarks.map(b => b.messageId === bookmark.messageId ? { ...b, ...patch } : b);
    }

    return (
        <div className="vc-bookmarks-row">
            <div className="vc-bookmarks-meta">
                <strong>{bookmark.author}</strong> · {locationOf(bookmark)} · {new Date(bookmark.timestamp).toLocaleString()}
            </div>
            <Paragraph className="vc-bookmarks-content">{bookmark.content}</Paragraph>
            <div className="vc-bookmarks-actions">
                <TextButton onClick={() => {
                    NavigationRouter.transitionTo(`/channels/${bookmark.guildId ?? "@me"}/${bookmark.channelId}/${bookmark.messageId}`);
                    close();
                }}>Jump</TextButton>
                <TextButton variant="danger" onClick={() => {
                    settings.store.bookmarks = settings.store.bookmarks.filter(b => b.messageId !== bookmark.messageId);
                }}>Remove</TextButton>
                <TextInput
                    className="vc-bookmarks-folder"
                    value={folder}
                    placeholder="Folder"
                    onChange={setFolder}
                    onBlur={() => update({ folder: folder.trim() || "Saved" })}
                />
            </div>
        </div>
    );
}

function BookmarksModal({ modalProps }: { modalProps: RenderModalProps; }) {
    const { bookmarks } = settings.use(["bookmarks"]);
    const [query, setQuery] = useState("");

    const q = query.toLowerCase();
    const shown = bookmarks
        .filter(b => !q || [b.content, b.author, b.folder].some(s => s.toLowerCase().includes(q)))
        .toSorted((a, b) => b.savedAt - a.savedAt);

    const folders = Map.groupBy(shown, b => b.folder);

    return (
        <Modal {...modalProps} title="Bookmarks" size="lg">
            <TextInput value={query} onChange={setQuery} placeholder="Search bookmarks, authors or folders" autoFocus />
            {!shown.length && <Paragraph className="vc-bookmarks-empty">
                {bookmarks.length ? "No bookmarks match your search." : "No bookmarks yet. Hover a message and click the bookmark icon to save it."}
            </Paragraph>}
            {[...folders].map(([folder, items]) => (
                <section key={folder}>
                    <h3 className="vc-bookmarks-folder-title">{folder} ({items.length})</h3>
                    {items.map(b => <BookmarkRow key={b.messageId} bookmark={b} close={modalProps.onClose} />)}
                </section>
            ))}
        </Modal>
    );
}

const openBookmarks = () => void openModal(props => <ErrorBoundary><BookmarksModal modalProps={props} /></ErrorBoundary>);

const BookmarksChatBarButton: ChatBarButtonFactory = ({ isMainChat }) => {
    const { showChatBarButton } = settings.use(["showChatBarButton"]);
    if (!isMainChat || !showChatBarButton) return null;

    return (
        <ChatBarButton tooltip="Bookmarks" onClick={openBookmarks}>
            <BookmarkIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "Bookmarks",
    description: "Bookmark messages into folders and find them later. Bookmarks sync between devices with Cloud settings sync",
    tags: ["Chat", "Organisation", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    messagePopoverButton: {
        icon: BookmarkIcon,
        render: msg => ({
            label: isBookmarked(msg.id) ? "Remove Bookmark" : "Bookmark",
            icon: BookmarkIcon,
            message: msg,
            channel: ChannelStore.getChannel(msg.channel_id),
            onClick: () => toggleBookmark(msg)
        })
    },

    chatBarButton: {
        icon: BookmarkIcon,
        render: BookmarksChatBarButton
    },

    commands: [{
        name: "bookmarks",
        description: "Open your bookmarked messages",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: openBookmarks
    }]
});
