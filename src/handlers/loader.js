// Finds every .js module in a folder (and its subfolders) and imports its default export

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return walk(path);
        return entry.name.endsWith(".js") ? [path] : [];
    });
}

export async function loadModules(folder) {
    const files = walk(join(SRC, folder)).sort();
    const modules = [];
    for (const file of files) {
        const mod = (await import(pathToFileURL(file).href)).default;
        if (!mod) throw new Error(`${file} has no default export`);
        modules.push({ ...mod, file: file.slice(SRC.length + 1).replaceAll("\\", "/") });
    }
    return modules;
}
