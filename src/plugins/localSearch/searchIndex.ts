/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";

export interface Entry {
    id: string;
    channelId: string;
    guildId: string | null;
    author: string;
    content: string;
    time: number;
}

interface IndexedEntry extends Entry {
    /** Lowercased, so searching only has to compare */
    text: string;
    from: string;
}

export interface Scope {
    guildId?: string | null;
    channelId?: string;
}

const MAX_ENTRIES = 100_000;
const MAX_RESULTS = 100;
const SAVE_DELAY_MS = 10_000;

const index = new Map<string, IndexedEntry>();
const toSave = new Map<string, Entry>();
const toDelete = new Set<string>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let userStore: DataStore.UseStore | undefined;
let savingFor: string | undefined;

export const size = () => index.size;

const withSearchText = (e: Entry): IndexedEntry => ({ ...e, text: e.content.toLowerCase(), from: e.author.toLowerCase() });

function scheduleSave() {
    if (userStore) saveTimer ??= setTimeout(save, SAVE_DELAY_MS);
}

async function save() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (!userStore) return;

    const entries = [...toSave];
    const ids = [...toDelete];
    toSave.clear();
    toDelete.clear();
    if (entries.length) await DataStore.setMany(entries, userStore);
    if (ids.length) await DataStore.delMany(ids, userStore);
}

export function add(entries: Entry[]) {
    for (const entry of entries) {
        index.set(entry.id, withSearchText(entry));
        toDelete.delete(entry.id);
        if (userStore) toSave.set(entry.id, entry);
    }

    // The ones that were added first make room
    for (const id of index.keys()) {
        if (index.size <= MAX_ENTRIES) break;
        remove(id);
    }
    scheduleSave();
}

export function remove(id: string) {
    if (!index.delete(id)) return;
    toSave.delete(id);
    if (userStore) toDelete.add(id);
    scheduleSave();
}

export function removeWhere(predicate: (entry: Entry) => boolean) {
    for (const entry of index.values()) if (predicate(entry)) remove(entry.id);
}

const openUserStore = (userId: string) => DataStore.createStore(`RustCordLocalSearch_${userId}`, "messages");

/** Loads what this account saved earlier, and saves new messages from now on */
export async function startSaving(userId: string) {
    // Discord reports every reconnect as a new connection
    if (savingFor === userId) return;
    savingFor = userId;

    const store = openUserStore(userId);
    const saved = await DataStore.values<Entry>(store);
    const fresh = [...index.values()].map(({ text, from, ...entry }) => entry);

    index.clear();
    userStore = store;
    for (const entry of saved) index.set(entry.id, withSearchText(entry));
    add(fresh);
}

/** Forgets everything in memory. What was saved stays. */
export async function unload() {
    savingFor = undefined;
    await save();
    userStore = undefined;
    index.clear();
    toSave.clear();
    toDelete.clear();
}

export async function deleteSaved(userId: string) {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    savingFor = userStore = undefined;
    toSave.clear();
    toDelete.clear();
    await DataStore.clear(openUserStore(userId));
}

/** Every word has to appear. "quoted words" stay together and from:name narrows it to one person. */
export function parseQuery(query: string) {
    const words: string[] = [];
    let from = "";
    for (const [, name, quotedName, quoted, word] of query.toLowerCase().matchAll(/from:(?:"([^"]+)"|(\S+))|"([^"]+)"|(\S+)/g)) {
        if (name || quotedName) from = name || quotedName;
        else words.push(quoted || word);
    }
    return { words, from };
}

export function search(query: string, { guildId, channelId }: Scope) {
    const { words, from } = parseQuery(query);
    if (!words.length && !from) return { results: [], total: 0 };

    const found: Entry[] = [];
    for (const entry of index.values()) {
        if (channelId !== undefined && entry.channelId !== channelId) continue;
        if (guildId !== undefined && entry.guildId !== guildId) continue;
        if (from && !entry.from.includes(from)) continue;
        if (words.every(w => entry.text.includes(w))) found.push(entry);
    }

    found.sort((a, b) => b.time - a.time);
    return { results: found.slice(0, MAX_RESULTS), total: found.length };
}
