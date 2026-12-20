/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Main-process side of custom plugins: the plugins folder and a network proxy limited to each plugin's approved hosts.
// The plugin code itself never runs here, only in a sandbox in the renderer.

import { debounce } from "@shared/debounce";
import { IpcEvents } from "@shared/IpcEvents";
import { lookup } from "dns/promises";
import { ipcMain, net, shell } from "electron";
import { FSWatcher, mkdirSync, watch } from "fs";
import { readdir, readFile, stat } from "fs/promises";
import { isIP } from "net";

import { listStorePlugins } from "./store";
import { CUSTOM_PLUGINS_DIR } from "./utils/constants";
import { ensureSafePath } from "./utils/ensureSafePath";

const PLUGIN_SUFFIX = ".plugin.js";
const MAX_PLUGIN_SIZE = 2 * 1024 * 1024;
const MAX_RESPONSE_SIZE = 5 * 1024 * 1024;
const FETCH_TIMEOUT = 15_000;

let watcher: FSWatcher | undefined;

function ensureDir() {
    mkdirSync(CUSTOM_PLUGINS_DIR, { recursive: true });
}

async function listPlugins() {
    ensureDir();
    const files = (await readdir(CUSTOM_PLUGINS_DIR)).filter(f => f.endsWith(PLUGIN_SUFFIX));

    const plugins = await Promise.all(files.map(async fileName => {
        const path = ensureSafePath(CUSTOM_PLUGINS_DIR, fileName);
        if (!path) return null;
        if ((await stat(path)).size > MAX_PLUGIN_SIZE) return { fileName, code: "", error: "File is larger than 2 MB" };
        return { fileName, code: await readFile(path, "utf-8") };
    }));

    return plugins.filter(p => p != null);
}

function isPrivateAddress(address: string) {
    if (address.includes(":")) {
        const a = address.toLowerCase();
        return a === "::1" || a === "::" || a.startsWith("fc") || a.startsWith("fd") || a.startsWith("fe80") || a.startsWith("::ffff:");
    }
    const [a, b] = address.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function hostMatches(host: string, allowed: string) {
    allowed = allowed.toLowerCase();
    return allowed.startsWith("*.")
        ? host.endsWith(allowed.slice(1)) || host === allowed.slice(2)
        : host === allowed;
}

interface FetchRequest {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: string;
}

const MAX_REDIRECTS = 5;

async function validateAndPin(url: URL, allowedHosts: string[]) {
    if (url.protocol !== "https:") throw new Error("Only https:// URLs are allowed");
    const host = url.hostname.toLowerCase();
    if (!allowedHosts.some(h => hostMatches(host, h))) throw new Error(`${host} isn't one of this plugin's approved sites`);

    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (addresses.some(a => isPrivateAddress(a.address))) throw new Error(`${host} points to a private network address`);

    const pinnedUrl = new URL(url.href);
    const addr = addresses[0].address;
    pinnedUrl.hostname = addr.includes(":") ? `[${addr}]` : addr;
    return { pinnedUrl, host };
}

async function proxyFetch(request: FetchRequest, allowedHosts: string[]) {
    let url = new URL(request.url);
    let method = (request.method ?? "GET").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(method)) throw new Error(`Method ${method} isn't allowed`);

    const baseHeaders = Object.fromEntries(Object.entries(request.headers ?? {})
        .filter(([k]) => !/^(cookie|host|origin|referer)$/i.test(k)));
    let body: string | undefined = method === "GET" || method === "HEAD" ? undefined : request.body;

    for (let i = 0; i <= MAX_REDIRECTS; i++) {
        const { pinnedUrl, host } = await validateAndPin(url, allowedHosts);

        const res = await net.fetch(pinnedUrl.href, {
            method,
            headers: { ...baseHeaders, Host: host },
            body,
            credentials: "omit",
            redirect: "manual",
            signal: AbortSignal.timeout(FETCH_TIMEOUT)
        });

        if (res.status >= 300 && res.status < 400) {
            const location = res.headers.get("location");
            if (!location) throw new Error(`Redirect ${res.status} without a Location header`);
            if (i === MAX_REDIRECTS) throw new Error("Too many redirects");
            url = new URL(location, url);
            // Redirects drop the body and switch to GET (except 307/308)
            if (res.status !== 307 && res.status !== 308) { method = "GET"; body = undefined; }
            continue;
        }

        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > MAX_RESPONSE_SIZE) throw new Error("Response is larger than 5 MB");

        return {
            status: res.status,
            statusText: res.statusText,
            headers: Object.fromEntries(res.headers),
            body: new TextDecoder().decode(buffer)
        };
    }

    throw new Error("Too many redirects");
}

// Store plugins always load. Plugins from the plugins folder only load with Plugin Dev Mode on
ipcMain.handle(IpcEvents.CUSTOM_PLUGINS_LIST, async ({ sender }, includeFolder: boolean) => {
    const store = await listStorePlugins();
    if (!includeFolder) return store;

    ensureDir();
    watcher ??= watch(CUSTOM_PLUGINS_DIR, { persistent: false }, debounce(() => {
        if (!sender.isDestroyed()) sender.postMessage(IpcEvents.CUSTOM_PLUGINS_CHANGED, void 0);
    }, 300));
    return [...await listPlugins(), ...store];
});

ipcMain.handle(IpcEvents.CUSTOM_PLUGINS_OPEN_FOLDER, () => {
    ensureDir();
    return shell.openPath(CUSTOM_PLUGINS_DIR);
});

ipcMain.handle(IpcEvents.CUSTOM_PLUGINS_FETCH, (_, request: FetchRequest, allowedHosts: string[]) => {
    if (typeof request?.url !== "string" || !Array.isArray(allowedHosts)) throw new Error("Invalid request");
    return proxyFetch(request, allowedHosts.filter(h => typeof h === "string"));
});
