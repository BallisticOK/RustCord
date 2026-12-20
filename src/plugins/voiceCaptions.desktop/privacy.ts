/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Audio and transcripts must never leave this computer. Every request the
// native helper makes goes through here: the destination must be localhost
// and redirects are refused outright, so a local helper (or something
// impersonating one) cannot bounce a request to a remote server.

export function localhostUrl(raw: string): URL | null {
    try {
        const url = new URL(raw);
        if (url.protocol !== "http:" && url.protocol !== "https:") return null;
        if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname)) return null;
        return url;
    } catch {
        return null;
    }
}

export function ollamaUrl(port: number, path: string): URL | null {
    const p = Number(port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return null;
    return new URL(`http://127.0.0.1:${p}${path}`);
}

export const REDIRECT_REFUSED = "Refused to follow a redirect from the local helper, so nothing was sent outside this computer.";

export async function fetchLocalhost(
    url: URL,
    init: RequestInit = {},
    fetchFn: typeof fetch = fetch
): Promise<Response> {
    if (!localhostUrl(url.href)) throw new Error("Refused to contact a non-localhost address.");
    const res = await fetchFn(url, { ...init, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) throw new Error(REDIRECT_REFUSED);
    return res;
}
