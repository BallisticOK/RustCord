/*
 * RustCord, a modification for Discord's desktop app
 * Copyright (c) 2022 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { fetchBuffer, fetchJson } from "@main/utils/http";
import { RUSTCORD_USER_AGENT } from "@shared/rustcordUserAgent";
import { rename, writeFile } from "fs/promises";
import { join } from "path";

import gitHash from "~git-hash";
import gitRemote from "~git-remote";

import { Updater } from ".";
import { RUSTCORD_FILES } from "./common";

const API_BASE = `https://api.github.com/repos/${gitRemote}`;
// Discord can't open until the splash screen's update is done, so that one gives up early
const SPLASH_CHECK_TIMEOUT = 5_000;
const SPLASH_DOWNLOAD_TIMEOUT = 30_000;

type UpdateFile = readonly [path: string, contents: Buffer];

let PendingUpdates = [] as [string, string][];
let pendingHash = "";

async function githubGet<T = any>(endpoint: string, signal?: AbortSignal) {
    return fetchJson<T>(API_BASE + endpoint, {
        signal,
        headers: {
            Accept: "application/vnd.github+json",
            // "All API requests MUST include a valid User-Agent header.
            // Requests with no User-Agent header will be rejected."
            "User-Agent": RUSTCORD_USER_AGENT
        }
    });
}

async function listUpdates() {
    const isOutdated = await fetchUpdate();
    if (!isOutdated) return [];

    const data = await githubGet(`/compare/${gitHash}...HEAD`);

    return data.commits.map((c: any) => ({
        // github api only sends the long sha
        hash: c.sha.slice(0, 7),
        author: c.author?.login ?? c.commit?.author?.name ?? "Unknown Author",
        message: c.commit.message.split("\n")[0]
    }));
}

async function findUpdate(signal?: AbortSignal) {
    const data = await githubGet("/releases/tags/devbuild", signal);

    const hash = data.name.slice(data.name.lastIndexOf(" ") + 1);
    if (hash === gitHash)
        return false;

    pendingHash = hash;
    PendingUpdates = data.assets
        .filter(({ name }) => RUSTCORD_FILES.some(s => name.startsWith(s)))
        .map(({ name, browser_download_url }) => [name, browser_download_url]);

    return true;
}

async function downloadPending(signal?: AbortSignal): Promise<UpdateFile[]> {
    const files = await Promise.all(PendingUpdates.map(async ([name, url]) =>
        [name, await fetchBuffer(url, { signal })] as const
    ));

    // A release is briefly a mix of two versions while its files are being uploaded
    for (const name of RUSTCORD_FILES) {
        const contents = files.find(([fileName]) => fileName === name)?.[1];
        if (!contents?.length) throw new Error(`The update is missing ${name}`);
        if (name.endsWith(".js") && !contents.subarray(0, 100).toString().startsWith(`// RustCord ${pendingHash}`))
            throw new Error(`${name} belongs to another version, try again in a few minutes`);
    }

    return files.map(([name, contents]) => [join(__dirname, name), contents]);
}

/** Puts the new files next to the old ones first, so a failed write can't leave RustCord half updated */
export async function installUpdate(files: UpdateFile[]) {
    await Promise.all(files.map(([path, contents]) => writeFile(`${path}.new`, contents)));
    await Promise.all(files.map(([path]) => rename(`${path}.new`, path)));

    PendingUpdates = [];
}

/** Returns the files of a newer version, or null if there isn't one */
export async function downloadUpdate(onFound: () => void) {
    if (!await findUpdate(AbortSignal.timeout(SPLASH_CHECK_TIMEOUT))) return null;
    onFound();
    return downloadPending(AbortSignal.timeout(SPLASH_DOWNLOAD_TIMEOUT));
}

const fetchUpdate = () => findUpdate();

async function applyUpdate() {
    await installUpdate(await downloadPending());
    return true;
}

const HttpUpdater: Updater = {
    getRepo: async () => `https://github.com/${gitRemote}`,
    listUpdates,
    fetchUpdate,
    applyUpdate
};

export default HttpUpdater;
