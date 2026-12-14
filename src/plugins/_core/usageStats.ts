/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { isPluginEnabled } from "@api/PluginManager";
import { Settings, SettingsStore } from "@api/Settings";
import { getCloudUrl } from "@api/SettingsSync/cloudSetup";
import { gitHash } from "@shared/rustcordUserAgent";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";

import Plugins from "~plugins";

// Opt-in only. Nothing is sent unless the "Share anonymous usage stats" switch is on.
// The id is random and per install, so it can't be tied back to a Discord account.

const logger = new Logger("UsageStats");
const ID_KEY = "RustCord_statsId";
const LAST_KEY = "RustCord_statsLastSent";
const PROMPT_KEY = "RustCord_statsPromptShown";
const DAY = 24 * 60 * 60_000;

let timer: ReturnType<typeof setInterval> | undefined;

async function installId() {
    let id = await DataStore.get<string>(ID_KEY);
    if (!id) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
        await DataStore.set(ID_KEY, id);
    }
    return id;
}

// Core APIs are always on, so counting them says nothing
const enabledPlugins = () => Object.keys(Plugins).filter(name => !Plugins[name].required && !name.endsWith("API") && isPluginEnabled(name));

async function report(force = false) {
    if (!Settings.shareStats) return;
    const last = await DataStore.get<number>(LAST_KEY) ?? 0;
    if (!force && Date.now() - last < DAY) return;

    try {
        const res = await fetch(new URL("/v1/stats", getCloudUrl()), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: await installId(), version: gitHash, plugins: enabledPlugins() })
        });
        if (!res.ok) throw new Error(`Cloud answered ${res.status}`);
        await DataStore.set(LAST_KEY, Date.now());
    } catch (e) {
        logger.warn("Couldn't send usage stats", e);
    }
}

async function forget() {
    const id = await DataStore.get<string>(ID_KEY);
    await DataStore.del(LAST_KEY);
    if (!id) return;
    fetch(new URL(`/v1/stats/${id}`, getCloudUrl()), { method: "DELETE" }).catch(() => { });
}

async function maybeAsk() {
    if (Settings.shareStats || IS_REPORTER || await DataStore.get(PROMPT_KEY)) return;
    await DataStore.set(PROMPT_KEY, true);
    showNotification({
        title: "Help show what people use?",
        body: "Click to share anonymous stats: a random id, your RustCord version and which plugins you have on, once a day. No Discord info. You can turn it off on the RustCord tab.",
        permanent: true,
        onClick: () => {
            Settings.shareStats = true;
        }
    });
}

export default definePlugin({
    name: "UsageStats",
    description: "Sends anonymous usage stats to RustCord Cloud, only if you turn on \"Share anonymous usage stats\"",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,

    start() {
        SettingsStore.addChangeListener("shareStats", on => on ? report(true) : forget());
        setTimeout(() => {
            report();
            // A while after the badge prompt, so the two don't pop up together
            setTimeout(maybeAsk, 60_000);
        }, 30_000);
        timer = setInterval(report, 60 * 60_000);
    },

    stop() {
        clearInterval(timer);
    }
});
