/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { convertVencordDataStoreKey, VENCORD_DATABASES } from "@shared/vencordImport";

import { promisifyRequest } from "./index";

/** Whether this launch copied plugin data over from Vencord */
export let importedFromVencord = false;

const existingDatabases = (async () => {
    try {
        return new Set((await indexedDB.databases()).map(db => db.name));
    } catch {
        return new Set<string | undefined>();
    }
})();

/**
 * Copies a Vencord IndexedDB database into its RustCord counterpart, the first time the RustCord one is opened.
 * Vencord's database is left untouched.
 */
export async function importVencordDatabase(dbName: string) {
    const mapping = VENCORD_DATABASES.find(db => db.to === dbName);
    if (!mapping) return;

    const existing = await existingDatabases;
    if (existing.has(mapping.to) || !existing.has(mapping.from)) return;

    try {
        const source = await promisifyRequest(indexedDB.open(mapping.from));
        let entries: [IDBValidKey, unknown][] = [];
        if (source.objectStoreNames.contains(mapping.fromStore)) {
            const store = source.transaction(mapping.fromStore, "readonly").objectStore(mapping.fromStore);
            const [keys, values] = await Promise.all([promisifyRequest(store.getAllKeys()), promisifyRequest(store.getAll())]);
            entries = keys.map((key, i) => [key, values[i]]);
        }
        source.close();

        const request = indexedDB.open(mapping.to);
        request.onupgradeneeded = () => request.result.createObjectStore(mapping.toStore);
        const target = await promisifyRequest(request);
        const tx = target.transaction(mapping.toStore, "readwrite");
        const store = tx.objectStore(mapping.toStore);
        for (const [key, value] of entries) {
            const newKey = convertVencordDataStoreKey(key);
            if (newKey != null) store.put(value, newKey);
        }
        await promisifyRequest(tx);
        target.close();

        if (entries.length) importedFromVencord = true;
    } catch (e) {
        console.error(`[RustCord] Failed to import ${mapping.from} from Vencord`, e);
    }
}
