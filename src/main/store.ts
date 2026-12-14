/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Installs plugins and themes from the RustCord store. Everything is downloaded and checked here in
// the main process: the file must match the hash the store lists, and that listing must carry a valid
// signature from the store's key. The renderer only ever passes an id, never code or URLs.

import { IpcEvents } from "@shared/IpcEvents";
import { STORE_ID_PATTERN, STORE_PUBLIC_KEY, STORE_URL, StoreInstall, StoreListing, storeSignedMessage } from "@shared/store";
import { createHash, createPublicKey, verify } from "crypto";
import { ipcMain, net } from "electron";
import { mkdirSync } from "fs";
import { readdir, readFile, rm, writeFile } from "fs/promises";
import { join } from "path";

import { STORE_DIR, THEMES_DIR } from "./utils/constants";

const MAX_SIZE = 512 * 1024;

// An Ed25519 public key in DER form is this fixed prefix followed by the 32 raw key bytes
const publicKey = createPublicKey({
    key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(STORE_PUBLIC_KEY, "base64")]),
    format: "der",
    type: "spki"
});

const sha256 = (data: string) => createHash("sha256").update(data, "utf8").digest("hex");

function isSigned(install: Pick<StoreInstall, "id" | "kind" | "version" | "sha256" | "signature">) {
    try {
        const message = Buffer.from(storeSignedMessage(install.id, install.kind, install.version, install.sha256));
        return verify(null, message, publicKey, Buffer.from(install.signature, "base64"));
    } catch {
        return false;
    }
}

/** Checks a file against its saved install info. Returns why it fails, or nothing when it's fine */
function checkFile(install: StoreInstall, code: string) {
    if (sha256(code) !== install.sha256) return "The file was changed after it was installed. Reinstall it from the store.";
    if (!isSigned(install)) return "The store signature doesn't match. Reinstall it from the store.";
}

const pluginFile = (id: string) => join(STORE_DIR, `${id}.plugin.js`);
const themeFileName = (id: string) => `store-${id}.theme.css`;
const infoFile = (id: string) => join(STORE_DIR, `${id}.store.json`);

function ensureDir() {
    mkdirSync(STORE_DIR, { recursive: true });
}

async function readInstalls() {
    ensureDir();
    const files = (await readdir(STORE_DIR)).filter(f => f.endsWith(".store.json"));
    const installs: StoreInstall[] = [];
    for (const f of files) {
        try {
            const info = JSON.parse(await readFile(join(STORE_DIR, f), "utf8")) as StoreInstall;
            if (STORE_ID_PATTERN.test(info.id) && (info.kind === "plugin" || info.kind === "theme")) installs.push(info);
        } catch { }
    }
    return installs;
}

/** Installed store plugins, checked again on every load. Used by the custom plugin loader */
export async function listStorePlugins() {
    const installs = (await readInstalls()).filter(i => i.kind === "plugin");
    return Promise.all(installs.map(async install => {
        const fileName = `store/${install.id}.plugin.js`;
        try {
            const code = await readFile(pluginFile(install.id), "utf8");
            const error = checkFile(install, code);
            return { fileName, code: error ? "" : code, error, store: { id: install.id, version: install.version } };
        } catch {
            return { fileName, code: "", error: "The plugin file is missing. Reinstall it from the store.", store: { id: install.id, version: install.version } };
        }
    }));
}

async function fetchText(url: string) {
    const res = await net.fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`The store answered ${res.status}`);
    const text = await res.text();
    if (text.length > MAX_SIZE * 2) throw new Error("The store sent too much data");
    return text;
}

async function install(id: string) {
    if (typeof id !== "string" || !STORE_ID_PATTERN.test(id)) throw new Error("Invalid store id");

    const { items, publicKey: serverKey } = JSON.parse(await fetchText(STORE_URL)) as { items: StoreListing[]; publicKey: string; };
    if (serverKey && serverKey !== STORE_PUBLIC_KEY) throw new Error("The store's key changed. Update RustCord first.");

    const listing = items.find(i => i.id === id);
    if (!listing) throw new Error("That isn't in the store any more");
    if (listing.kind !== "plugin" && listing.kind !== "theme") throw new Error("Unknown store item type");

    const info: StoreInstall = {
        id: listing.id,
        kind: listing.kind,
        name: String(listing.name).slice(0, 64),
        version: listing.version,
        sha256: listing.sha256,
        signature: listing.signature
    };
    if (!isSigned(info)) throw new Error("The store signature doesn't check out, so it wasn't installed");

    const code = await fetchText(`${STORE_URL}/${encodeURIComponent(id)}/code`);
    if (code.length > MAX_SIZE) throw new Error("The file is too big");
    if (sha256(code) !== info.sha256) throw new Error("The download doesn't match what the store reviewed, so it wasn't installed");

    ensureDir();
    if (info.kind === "plugin") {
        await writeFile(pluginFile(id), code, "utf8");
    } else {
        mkdirSync(THEMES_DIR, { recursive: true });
        await writeFile(join(THEMES_DIR, themeFileName(id)), code, "utf8");
    }
    await writeFile(infoFile(id), JSON.stringify(info, null, 4), "utf8");

    // Only counts towards popularity; failures don't matter
    net.fetch(`${STORE_URL}/${encodeURIComponent(id)}/install`, { method: "POST" }).catch(() => { });

    return { ...info, themeFile: info.kind === "theme" ? themeFileName(id) : undefined };
}

async function uninstall(id: string) {
    if (typeof id !== "string" || !STORE_ID_PATTERN.test(id)) throw new Error("Invalid store id");
    await rm(pluginFile(id), { force: true });
    await rm(join(THEMES_DIR, themeFileName(id)), { force: true });
    await rm(infoFile(id), { force: true });
}

ipcMain.handle(IpcEvents.STORE_INSTALLED, () => readInstalls());
ipcMain.handle(IpcEvents.STORE_INSTALL, (_, id: string) => install(id));
ipcMain.handle(IpcEvents.STORE_UNINSTALL, (_, id: string) => uninstall(id));
