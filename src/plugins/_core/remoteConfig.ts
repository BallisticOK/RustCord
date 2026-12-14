/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { setCustomPluginEnabled } from "@api/CustomPlugins";
import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { isPluginEnabled, KILL_SWITCH_KEY, remotelyDisabled, startPlugin, stopPlugin } from "@api/PluginManager";
import { Settings } from "@api/Settings";
import { getCloudUrl } from "@api/SettingsSync/cloudSetup";
import { Devs } from "@utils/constants";
import { localStorage } from "@utils/localStorage";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { Alerts } from "@webpack/common";

import Plugins from "~plugins";

// Checks RustCord Cloud for announcements from the RustCord team, and for plugins that were switched
// off for everyone because they broke. Only reads; nothing about you is sent.

const logger = new Logger("RemoteConfig");
const SEEN_NOTICES = "RustCord_seenNotices";
const SEEN_KILLS = "RustCord_seenKills";
const CHECK_EVERY = 30 * 60_000;

interface Notice {
    id: string;
    title: string;
    body: string;
    link?: string;
    level: "info" | "important";
}

interface ClientConfig {
    notices: Notice[];
    killSwitch: { plugins: Record<string, string>; store: Record<string, string>; };
}

const openLink = (url?: string) => url && RustCordNative.native.openExternal(url);

async function applyKillSwitch({ plugins, store }: ClientConfig["killSwitch"]) {
    const seen: string[] = await DataStore.get(SEEN_KILLS) ?? [];
    const tell = (key: string, title: string, body: string) => {
        if (seen.includes(key)) return;
        seen.push(key);
        showNotification({ title, body, permanent: true });
    };

    // Plugins switched back on: they run again (patches need a restart)
    for (const name of Object.keys(remotelyDisabled)) {
        if (name in plugins) continue;
        delete remotelyDisabled[name];
        const p = Plugins[name];
        if (p && !p.started && isPluginEnabled(name) && !p.patches?.length) startPlugin(p);
    }

    for (const [name, reason] of Object.entries(plugins)) {
        const p = Plugins[name];
        if (!p || p.required) continue;
        remotelyDisabled[name] = reason;

        if (!Settings.plugins[name]?.enabled) continue;
        const needsRestart = !!p.patches?.length;
        if (p.started) stopPlugin(p);
        tell(
            `plugin:${name}:${reason}`,
            `RustCord switched off ${name}`,
            `${reason || "It's broken right now."} It turns back on by itself once it's fixed.${needsRestart ? " Restart Discord for it to be fully off." : ""}`
        );
    }

    localStorage.setItem(KILL_SWITCH_KEY, JSON.stringify(plugins));

    for (const [id, reason] of Object.entries(store)) {
        const fileName = `store/${id}.plugin.js`;
        if (!Settings.customPlugins.plugins[fileName]?.enabled) continue;
        await setCustomPluginEnabled(fileName, false);
        tell(`store:${id}:${reason}`, "RustCord switched off a store plugin", `${id}: ${reason || "It was pulled from the store."}`);
    }

    await DataStore.set(SEEN_KILLS, seen.slice(-200));
}

async function showNotices(notices: Notice[]) {
    const seen: string[] = await DataStore.get(SEEN_NOTICES) ?? [];
    const fresh = notices.filter(n => !seen.includes(n.id));
    if (!fresh.length) return;

    for (const n of fresh) {
        if (n.level === "important") {
            Alerts.show({
                title: n.title,
                body: n.body,
                confirmText: n.link ? "Open link" : "Got it",
                cancelText: n.link ? "Close" : undefined,
                onConfirm: () => openLink(n.link)
            });
        } else {
            showNotification({ title: n.title, body: n.body, permanent: true, onClick: () => openLink(n.link) });
        }
    }

    await DataStore.set(SEEN_NOTICES, [...seen, ...fresh.map(n => n.id)].slice(-200));
}

async function check() {
    try {
        const res = await fetch(new URL("/v1/client-config", getCloudUrl()), { cache: "no-store" });
        if (!res.ok) throw new Error(`Cloud answered ${res.status}`);
        const config: ClientConfig = await res.json();
        await applyKillSwitch(config.killSwitch ?? { plugins: {}, store: {} });
        if (!IS_REPORTER) await showNotices(config.notices ?? []);
    } catch (e) {
        logger.warn("Couldn't check for announcements", e);
    }
}

let timer: ReturnType<typeof setInterval> | undefined;

export default definePlugin({
    name: "RemoteConfig",
    description: "Shows announcements from the RustCord team and switches off plugins that broke after a Discord update",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,

    start() {
        setTimeout(check, 10_000);
        timer = setInterval(check, CHECK_EVERY);
    },

    stop() {
        clearInterval(timer);
    }
});
