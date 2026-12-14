// Tiny JSON file storage in DATA_DIR (a Docker volume in production). Fine for one bot process.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = process.env.DATA_DIR || "./data";
mkdirSync(DATA_DIR, { recursive: true });

export function load(name, fallback) {
    try {
        return JSON.parse(readFileSync(join(DATA_DIR, name + ".json"), "utf8"));
    } catch {
        return fallback;
    }
}

export function save(name, value) {
    const file = join(DATA_DIR, name + ".json");
    writeFileSync(file + ".tmp", JSON.stringify(value, null, 2));
    renameSync(file + ".tmp", file);
}
