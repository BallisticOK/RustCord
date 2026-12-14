// Warning history, saved in DATA_DIR

import { load, save } from "../lib/storage.js";

const data = load("warnings", {});

export const getWarnings = id => data[id] ?? [];

export function addWarning(id, w) {
    (data[id] ??= []).push(w);
    save("warnings", data);
    return data[id].length;
}

export function clearWarnings(id) {
    const n = data[id]?.length ?? 0;
    delete data[id];
    save("warnings", data);
    return n;
}
