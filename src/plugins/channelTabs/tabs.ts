/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { NavigationRouter, UserStore } from "@webpack/common";

export interface Tab {
    key: number;
    guildId: string | null;
    channelId: string | null;
}

interface TabState {
    tabs: Tab[];
    active: number;
}

const MAX_TABS = 25;

let state: TabState = { tabs: [], active: 0 };
let nextKey = 1;
const listeners = new Set<() => void>();

// Each account has its own tabs
const storageKey = () => `ChannelTabs_${UserStore.getCurrentUser().id}`;

export const getState = () => state;

export function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}

function update(next: TabState) {
    state = next;
    listeners.forEach(l => l());
    DataStore.set(storageKey(), { tabs: next.tabs, index: next.tabs.findIndex(t => t.key === next.active) });
}

const newTab = (guildId: string | null, channelId: string | null): Tab => ({ key: nextKey++, guildId, channelId });

const navigate = ({ guildId, channelId }: Tab) =>
    NavigationRouter.transitionTo(`/channels/${guildId ?? "@me"}${channelId ? `/${channelId}` : ""}`);

/** Brings back the saved tabs. Whatever Discord has open goes in the tab that was active. */
export async function restore(getLocation: () => readonly [guildId: string | null, channelId: string | null]) {
    // Until these are loaded, nothing may be saved over them
    state = { tabs: [], active: 0 };
    const saved = await DataStore.get<{ tabs: Tab[]; index: number; }>(storageKey());
    const tabs = saved?.tabs.map(t => newTab(t.guildId, t.channelId)) ?? [];
    if (!tabs.length) tabs.push(newTab(null, null));

    state = { tabs, active: (tabs[saved?.index ?? 0] ?? tabs[0]).key };
    onNavigate(...getLocation());
}

/** The active tab follows you around, like in a browser */
export function onNavigate(guildId: string | null, channelId: string | null) {
    const active = state.tabs.find(t => t.key === state.active);
    if (!active) return;
    update({ ...state, tabs: state.tabs.map(t => t === active ? { ...t, guildId, channelId } : t) });
}

export function openTab(guildId: string | null, channelId: string | null, background = false) {
    if (state.tabs.length >= MAX_TABS) return false;

    const tab = newTab(guildId, channelId);
    const at = state.tabs.findIndex(t => t.key === state.active) + 1;
    update({ tabs: state.tabs.toSpliced(at, 0, tab), active: background ? state.active : tab.key });
    if (!background) navigate(tab);
    return true;
}

export function activateTab(key: number) {
    const tab = state.tabs.find(t => t.key === key);
    if (!tab || key === state.active) return;
    update({ ...state, active: key });
    navigate(tab);
}

export function closeTab(key: number) {
    if (state.tabs.length < 2) return;

    const index = state.tabs.findIndex(t => t.key === key);
    const tabs = state.tabs.filter(t => t.key !== key);
    if (key !== state.active) return update({ ...state, tabs });

    const next = tabs[Math.min(index, tabs.length - 1)];
    update({ tabs, active: next.key });
    navigate(next);
}

export function closeOtherTabs(key: number) {
    update({ ...state, tabs: state.tabs.filter(t => t.key === key) });
    const [tab] = state.tabs;
    if (state.active === key) return;
    update({ ...state, active: key });
    navigate(tab);
}

export function moveTab(key: number, toKey: number) {
    const to = state.tabs.findIndex(t => t.key === toKey);
    const tab = state.tabs.find(t => t.key === key);
    if (!tab || to < 0 || key === toKey) return;
    update({ ...state, tabs: state.tabs.filter(t => t !== tab).toSpliced(to, 0, tab) });
}

export function cycleTab(step: 1 | -1) {
    const index = state.tabs.findIndex(t => t.key === state.active);
    activateTab(state.tabs.at((index + step) % state.tabs.length)!.key);
}
