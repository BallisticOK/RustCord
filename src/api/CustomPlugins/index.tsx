/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { Settings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import { useEffect, useReducer } from "@webpack/common";

import { getSettingValues, PluginInstance, startInstance, subscribeFluxForInstances } from "./host";
import { CustomPluginMeta, parseMeta } from "./meta";
import { askForPermissions } from "./PermissionModal";

export type { SettingDef } from "./host";
export { PERMISSIONS } from "./meta";

const logger = new Logger("CustomPlugins", "#a78bfa");

export interface CustomPluginEntry {
    fileName: string;
    meta: CustomPluginMeta;
    code: string;
    loadError?: string;
    instance?: PluginInstance;
    /** Set for plugins installed from the store */
    store?: { id: string; version: string; };
}

/** Whether this build can run custom plugins at all. They need the desktop app for the plugins folder and the store */
export const CUSTOM_PLUGINS_SUPPORTED = IS_DISCORD_DESKTOP || IS_VESKTOP;

const entries = new Map<string, CustomPluginEntry>();
const listeners = new Set<() => void>();
let unsubscribeFlux: (() => void) | undefined;
let watching = false;
let loading: Promise<void> | undefined;

const notify = () => listeners.forEach(l => l());

/** React hook that re-renders when the custom plugin list or any plugin's state changes */
export function useCustomPlugins() {
    const [, forceUpdate] = useReducer(x => x + 1, 0);
    useEffect(() => {
        listeners.add(forceUpdate);
        return () => void listeners.delete(forceUpdate);
    }, []);
    return [...entries.values()].sort((a, b) => a.meta.name.localeCompare(b.meta.name));
}

function config(fileName: string) {
    return Settings.customPlugins.plugins[fileName] ??= { enabled: false, granted: [], hosts: [], settings: {} };
}

/** Permissions and sites the plugin asks for that the user hasn't approved yet */
export function missingApprovals(entry: CustomPluginEntry) {
    const c = Settings.customPlugins.plugins[entry.fileName];
    return {
        permissions: entry.meta.permissions.filter(p => !c?.granted.includes(p)),
        hosts: entry.meta.permissions.includes("network") ? entry.meta.network.filter(h => !c?.hosts.includes(h)) : []
    };
}

async function start(entry: CustomPluginEntry) {
    if (entry.instance?.status === "running" || entry.loadError) return;
    const missing = missingApprovals(entry);
    if (missing.permissions.length || missing.hosts.length) return;

    entry.instance = await startInstance(entry.fileName, entry.meta, entry.code, notify);
    notify();
}

async function stop(entry: CustomPluginEntry) {
    await entry.instance?.stop();
    notify();
}

/** Reads store plugins, and the plugins folder in Plugin Dev Mode, and starts, restarts or stops plugins to match */
export function reloadCustomPlugins() {
    return loading ??= (async () => {
        try {
            const files = await RustCordNative.customPlugins.list(Settings.customPlugins.devMode);
            const seen = new Set<string>();

            for (const { fileName, code, error, store } of files) {
                seen.add(fileName);
                const existing = entries.get(fileName);
                if (existing && existing.code === code && existing.loadError === error) continue;

                if (existing) await stop(existing);
                const entry: CustomPluginEntry = { fileName, code, meta: parseMeta(code, fileName), loadError: error, store };
                entries.set(fileName, entry);
                if (config(fileName).enabled) await start(entry);
            }

            for (const [fileName, entry] of entries) {
                if (seen.has(fileName)) continue;
                await stop(entry);
                entries.delete(fileName);
            }
        } catch (e) {
            logger.error("Failed to load custom plugins", e);
        } finally {
            loading = undefined;
            notify();
        }
    })();
}

export async function setCustomPluginEnabled(fileName: string, enabled: boolean) {
    const entry = entries.get(fileName);
    if (!entry) return;
    const c = config(fileName);

    if (!enabled) {
        c.enabled = false;
        await stop(entry);
        return;
    }

    const missing = missingApprovals(entry);
    if (missing.permissions.length || missing.hosts.length) {
        if (!await askForPermissions(entry.meta)) return;
        c.granted = [...entry.meta.permissions];
        c.hosts = [...entry.meta.network];
    }

    c.enabled = true;
    await start(entry);
}

export async function restartCustomPlugin(fileName: string) {
    const entry = entries.get(fileName);
    if (!entry) return;
    await stop(entry);
    entry.instance = undefined;
    await start(entry);
}

export function setCustomPluginSetting(fileName: string, key: string, value: unknown) {
    const c = config(fileName);
    c.settings = { ...c.settings, [key]: value };
    const instance = entries.get(fileName)?.instance;
    if (instance) instance.emit("settingsChange", getSettingValues(instance));
}

/** Waits for any reload in progress, then reloads, so a change made just now is always picked up */
export async function refreshCustomPlugins() {
    await loading;
    await reloadCustomPlugins();
}

/** Plugin Dev Mode switch: creates the plugins folder and starts loading plugins from it */
export async function setDevMode(enabled: boolean) {
    Settings.customPlugins.devMode = enabled;
    // Turning it off drops the folder plugins; store plugins keep running
    await refreshCustomPlugins();
    notify();
}

export async function stopAllCustomPlugins() {
    unsubscribeFlux?.();
    unsubscribeFlux = undefined;
    await Promise.all([...entries.values()].map(stop));
    entries.clear();
}

export async function initCustomPlugins() {
    if (!CUSTOM_PLUGINS_SUPPORTED) return;

    if (!watching) {
        watching = true;
        RustCordNative.customPlugins.onChange(() => {
            if (Settings.customPlugins.devMode) reloadCustomPlugins();
        });
    }

    unsubscribeFlux ??= subscribeFluxForInstances(function* () {
        for (const entry of entries.values()) if (entry.instance) yield entry.instance;
    });

    await reloadCustomPlugins();
}
