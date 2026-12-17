/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import ErrorBoundary from "@components/ErrorBoundary";
import { Channel } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { classNameFactory } from "@utils/css";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import {
    ChannelStore, ContextMenuApi, GuildStore, IconUtils, Menu, ReadStateStore, RelationshipStore, SelectedChannelStore,
    SelectedGuildStore, showToast, useEffect, useRef, UserStore, useState, useStateFromStores
} from "@webpack/common";
import type { DragEvent, KeyboardEvent } from "react";

import { activateTab, closeOtherTabs, closeTab, cycleTab, getState, moveTab, onNavigate, openTab, restore, subscribe, Tab } from "./tabs";

const cl = classNameFactory("vc-channel-tabs-");
const logger = new Logger("ChannelTabs");
const SidebarActions = findByPropsLazy("openChannelAsSidebar", "closeChannelSidebar");

let draggedTab: number | null = null;

const currentLocation = () => [SelectedGuildStore.getGuildId() ?? null, SelectedChannelStore.getChannelId() ?? null] as const;

function describeTab({ guildId, channelId }: Tab) {
    const guild = guildId ? GuildStore.getGuild(guildId) : undefined;
    const guildIcon = guild && IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon, size: 32 });
    const channel = channelId ? ChannelStore.getChannel(channelId) : undefined;

    if (!channel) return { name: guild?.name ?? (guildId ? "Unavailable" : "Friends"), icon: guildIcon };
    if (guild) return { name: channel.isThread() ? channel.name : `#${channel.name}`, icon: guildIcon, title: `${channel.name} in ${guild.name}` };

    const user = UserStore.getUser(channel.recipients?.[0]);
    if (channel.isDM() && user) {
        return { name: RelationshipStore.getNickname(user.id) || user.globalName || user.username, icon: user.getAvatarURL(undefined, 32) };
    }
    return { name: channel.name || "Group chat", icon: IconUtils.getChannelIconURL({ id: channel.id, icon: channel.icon, size: 32 }) };
}

function canSplit(channel: Channel | undefined, baseId: string | undefined) {
    return !!channel && !!baseId && channel.id !== baseId && !channel.isCategory() && !channel.isForumLikeChannel() && !channel.isDirectory();
}

function openInSplitView(channel: Channel) {
    SidebarActions.openChannelAsSidebar({
        guildId: channel.guild_id,
        channelId: channel.id,
        baseChannelId: SelectedChannelStore.getChannelId(),
        details: { type: "chat" }
    });
}

function openInNewTab(channel: Channel, background = false) {
    if (!openTab(channel.guild_id ?? null, channel.id, background))
        showToast({ text: "That's all the tabs that fit. Close one first.", variant: "critical" });
}

function TabMenu({ tab }: { tab: Tab; }) {
    const channel = ChannelStore.getChannel(tab.channelId!);
    const isOnlyTab = getState().tabs.length < 2;

    return (
        <Menu.Menu navId="vc-channel-tabs" onClose={ContextMenuApi.closeContextMenu} aria-label="Tab">
            <Menu.MenuItem id="vc-tab-duplicate" label="Duplicate Tab" action={() => openTab(tab.guildId, tab.channelId)} />
            {canSplit(channel, SelectedChannelStore.getChannelId()) && (
                <Menu.MenuItem id="vc-tab-split" label="Open in Split View" action={() => openInSplitView(channel)} />
            )}
            <Menu.MenuItem id="vc-tab-close" label="Close Tab" disabled={isOnlyTab} action={() => closeTab(tab.key)} />
            <Menu.MenuItem id="vc-tab-close-others" label="Close Other Tabs" disabled={isOnlyTab} action={() => closeOtherTabs(tab.key)} />
        </Menu.Menu>
    );
}

function TabItem({ tab, isActive, canClose }: { tab: Tab; isActive: boolean; canClose: boolean; }) {
    const { name, icon, title, isUnread, mentions } = useStateFromStores(
        [ChannelStore, GuildStore, UserStore, RelationshipStore, ReadStateStore],
        () => ({
            ...describeTab(tab),
            isUnread: !isActive && !!tab.channelId && ReadStateStore.hasUnread(tab.channelId),
            mentions: tab.channelId ? ReadStateStore.getMentionCount(tab.channelId) : 0
        }),
        [tab, isActive],
        (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k])
    );

    const label = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        // Arrow keys switch tabs, so keyboard focus has to come along
        if (isActive && document.activeElement?.closest(`.${cl("list")}`)) label.current?.focus();
    }, [isActive]);

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === "ArrowRight") cycleTab(1);
        else if (e.key === "ArrowLeft") cycleTab(-1);
        else if (e.key === "Delete") closeTab(tab.key);
        else return;
        e.preventDefault();
    }

    return (
        <div
            className={cl("tab", { active: isActive, unread: isUnread })}
            draggable
            onDragStart={() => { draggedTab = tab.key; }}
            onDragEnd={() => { draggedTab = null; }}
            onDragOver={(e: DragEvent) => draggedTab !== null && e.preventDefault()}
            onDrop={() => draggedTab !== null && moveTab(draggedTab, tab.key)}
            onAuxClick={e => e.button === 1 && closeTab(tab.key)}
            onContextMenu={e => ContextMenuApi.openContextMenu(e, () => <TabMenu tab={tab} />)}
        >
            <button
                ref={label}
                type="button"
                role="tab"
                className={cl("label")}
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                title={title ?? name}
                onClick={() => activateTab(tab.key)}
                onKeyDown={onKeyDown}
            >
                {icon && <img className={cl("icon")} src={icon} alt="" />}
                <span className={cl("name")}>{name}</span>
                {mentions > 0 && <span className={cl("mentions")} aria-label={`${mentions} mentions`}>{mentions}</span>}
            </button>
            {canClose && (
                <button type="button" className={cl("button")} aria-label={`Close ${name}`} tabIndex={isActive ? 0 : -1} onClick={() => closeTab(tab.key)}>
                    <svg viewBox="0 0 12 12" width={10} height={10} aria-hidden>
                        <path d="m2 2 8 8m0-8-8 8" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
                    </svg>
                </button>
            )}
        </div>
    );
}

function TabStrip() {
    const [{ tabs, active }, setState] = useState(getState);
    useEffect(() => subscribe(() => setState(getState())), []);

    return (
        <div className={cl("strip")}>
            <div className={cl("list")} role="tablist" aria-label="Open channels">
                {tabs.map(tab => <TabItem key={tab.key} tab={tab} isActive={tab.key === active} canClose={tabs.length > 1} />)}
            </div>
            <button type="button" className={cl("button")} aria-label="New tab" title="New tab" onClick={() => openTab(...currentLocation())}>
                <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden>
                    <path d="M6 1.5v9M1.5 6h9" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
                </svg>
            </button>
        </div>
    );
}

const channelMenuPatch: NavContextMenuPatchCallback = (children, props) => {
    const channel: Channel | undefined = props.channel ?? (props.user && ChannelStore.getChannel(ChannelStore.getDMFromUserId(props.user.id)!));
    if (!channel || channel.isCategory()) return;

    const group = findGroupChildrenByChildId(["mark-channel-read", "channel-mark-read"], children) ?? children;
    group.push(
        <Menu.MenuItem id="vc-open-in-tab" label="Open in New Tab" action={() => openInNewTab(channel, true)} />,
        canSplit(channel, SelectedChannelStore.getChannelId())
            ? <Menu.MenuItem id="vc-open-in-split" label="Open in Split View" action={() => openInSplitView(channel)} />
            : null
    );
};

function onKeyDown(e: globalThis.KeyboardEvent) {
    if (!e.ctrlKey || e.altKey || e.metaKey || e.key !== "Tab") return;
    e.preventDefault();
    e.stopPropagation();
    cycleTab(e.shiftKey ? -1 : 1);
}

const restoreTabs = () => restore(currentLocation).catch(e => logger.error("Couldn't bring back your tabs", e));

export default definePlugin({
    name: "ChannelTabs",
    description: "Keep several channels open in tabs, and put two side by side. Right click a channel to open it in a new tab or in split view. Ctrl+Tab switches tabs",
    tags: ["Organisation", "Servers"],
    authors: [Devs.BallisticOK],

    patches: [
        {
            find: '?"BACK_FORWARD_NAVIGATION":',
            replacement: [
                {
                    // Discord's own tabs win if they're switched on
                    match: /growLeading:(\i)(,leading:.{0,200}?)\1&&(\(0,\i\.jsx\)\(\i,\{\}\))(.{0,200}?title:)\1\?/,
                    replace: "growLeading:true$2($1?$3:$self.renderTabs({}))$4true?"
                }
            ]
        },
        // Discord only draws threads beside a text channel, so let it draw any channel there
        {
            find: "renderThreadSidebar(){",
            replacement: {
                match: /if\(this\.isChatInSidebar\(\)\)(\{\i=\(0,\i\.jsx\)\(\i\.\i,\{channelId:(\i\.channelId),baseChannelId:)\2/,
                replace: "$1(this.isChatInSidebar()?$2:this.props.channel.id)"
            }
        }
    ],

    contextMenus: {
        "channel-context": channelMenuPatch,
        "thread-context": channelMenuPatch,
        "user-context": channelMenuPatch,
        "gdm-context": channelMenuPatch
    },

    start() {
        if (UserStore.getCurrentUser()) restoreTabs();
        document.addEventListener("keydown", onKeyDown, true);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
    },

    flux: {
        CONNECTION_OPEN: restoreTabs,
        CHANNEL_SELECT: () => onNavigate(...currentLocation())
    },

    renderTabs: ErrorBoundary.wrap(TabStrip, { noop: true })
});
