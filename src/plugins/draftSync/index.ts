/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Settings } from "@api/Settings";
import { getCloudBlob, putCloudBlob } from "@api/SettingsSync/cloudBlobs";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { filters, findLazy } from "@webpack";
import { DraftStore, DraftType, SelectedChannelStore, showToast, UserStore } from "@webpack/common";

// Channel id -> draft text. An empty string means the draft was cleared, so other devices clear it too
type Drafts = Record<string, { text: string; at: number; }>;

const logger = new Logger("DraftSync");
const DraftManager = findLazy(filters.byProps("clearDraft", "saveDraft"));

// Cleared drafts are remembered for a week so every device has time to see them
const TOMBSTONE_MS = 7 * 24 * 60 * 60_000;

// What we last agreed with the Cloud on. Only text changes are synced, never timestamps,
// otherwise two devices would keep re-saving the same draft back and forth
let known: Drafts = {};
let lastWritten = 0;
let pushTimer: ReturnType<typeof setInterval> | undefined;
let pullTimer: ReturnType<typeof setInterval> | undefined;
let warned = false;

function localDrafts() {
    const mine = DraftStore.getState()[UserStore.getCurrentUser()?.id ?? ""] ?? {};
    const out: Record<string, string> = {};
    for (const [channelId, drafts] of Object.entries(mine)) {
        const text = (drafts as any)?.[DraftType.ChannelMessage]?.draft;
        if (text) out[channelId] = text;
    }
    return out;
}

function fail(e: unknown) {
    logger.warn("Draft sync failed", e);
    if (warned) return;
    warned = true;
    showToast({ text: `Couldn't sync drafts: ${(e as Error)?.message ?? e}`, variant: "critical" });
}

async function push() {
    if (!Settings.cloud.authenticated || !UserStore.getCurrentUser()) return;

    const local = localDrafts();
    const now = Date.now();
    const next: Drafts = {};
    let changed = false;

    for (const [id, text] of Object.entries(local)) {
        if (known[id]?.text === text) next[id] = known[id];
        else {
            next[id] = { text, at: now };
            changed = true;
        }
    }
    for (const [id, entry] of Object.entries(known)) {
        if (id in local) continue;
        if (entry.text) {
            next[id] = { text: "", at: now };
            changed = true;
        } else if (now - entry.at < TOMBSTONE_MS) {
            next[id] = entry;
        }
    }
    if (!changed) return;

    try {
        lastWritten = await putCloudBlob("drafts", next);
        known = next;
    } catch (e) {
        fail(e);
    }
}

async function pull() {
    if (!Settings.cloud.authenticated || !UserStore.getCurrentUser()) return;

    try {
        const res = await getCloudBlob<Drafts>("drafts", lastWritten);
        if (!res) return;
        lastWritten = res.written;

        const local = localDrafts();
        const typingIn = document.hasFocus() ? SelectedChannelStore.getChannelId() : null;

        for (const [id, remote] of Object.entries(res.value)) {
            if ((known[id]?.at ?? 0) >= remote.at) continue;
            // Don't change the box the user is typing in right now
            if (id === typingIn) continue;

            if (remote.text && local[id] !== remote.text) DraftManager.saveDraft(id, remote.text, DraftType.ChannelMessage);
            else if (!remote.text && local[id]) DraftManager.clearDraft(id, DraftType.ChannelMessage);
            known[id] = remote;
        }
    } catch (e) {
        fail(e);
    }
}

export default definePlugin({
    name: "DraftSync",
    description: "Syncs unsent messages between your devices through RustCord Cloud, so you can start a message on one and finish it on another. Needs Cloud sign-in",
    tags: ["Chat", "Utility"],
    authors: [Devs.BallisticOK],

    start() {
        warned = false;
        // Pull first so this device doesn't push stale drafts over newer ones
        setTimeout(async () => {
            await pull();
            pushTimer = setInterval(push, 15_000);
        }, 10_000);
        pullTimer = setInterval(pull, 60_000);
        window.addEventListener("focus", pull);
        window.addEventListener("blur", push);
    },

    stop() {
        clearInterval(pushTimer);
        clearInterval(pullTimer);
        window.removeEventListener("focus", pull);
        window.removeEventListener("blur", push);
    }
});
