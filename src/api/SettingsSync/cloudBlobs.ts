/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Settings } from "@api/Settings";
import { deflateSync, inflateSync } from "fflate";

import { checkCloudUrlCsp, getCloudAuth, getCloudUrl } from "./cloudSetup";

/** Private per-user data stored on RustCord Cloud next to synced settings */
export type CloudBlobKind = "backup" | "drafts";

/** Uploads compressed JSON. Returns the server's timestamp, or throws */
export async function putCloudBlob(kind: CloudBlobKind, value: unknown): Promise<number> {
    if (!Settings.cloud.authenticated || !await checkCloudUrlCsp()) throw new Error("Not signed in to RustCord Cloud");

    const res = await fetch(new URL(`/v1/${kind}`, getCloudUrl()), {
        method: "PUT",
        headers: { Authorization: await getCloudAuth(), "Content-Type": "application/octet-stream" },
        body: deflateSync(new TextEncoder().encode(JSON.stringify(value))) as Uint8Array<ArrayBuffer>
    });
    if (res.status === 413) throw new Error("It's too large for RustCord Cloud (over 4MB compressed)");
    if (!res.ok) throw new Error(`RustCord Cloud answered ${res.status}`);
    return (await res.json()).written;
}

/** Downloads and parses a blob. Returns null if there is none, or if it hasn't changed since `knownWritten` */
export async function getCloudBlob<T>(kind: CloudBlobKind, knownWritten?: number): Promise<{ value: T; written: number; } | null> {
    if (!Settings.cloud.authenticated || !await checkCloudUrlCsp()) throw new Error("Not signed in to RustCord Cloud");

    const res = await fetch(new URL(`/v1/${kind}`, getCloudUrl()), {
        headers: {
            Authorization: await getCloudAuth(),
            Accept: "application/octet-stream",
            ...(knownWritten ? { "If-None-Match": String(knownWritten) } : {})
        }
    });
    if (res.status === 404 || res.status === 304) return null;
    if (!res.ok) throw new Error(`RustCord Cloud answered ${res.status}`);

    const bytes = new Uint8Array(await res.arrayBuffer());
    return {
        value: JSON.parse(new TextDecoder().decode(inflateSync(bytes))),
        written: Number(res.headers.get("etag"))
    };
}

/** When the blob was last written, or null if there is none */
export async function getCloudBlobDate(kind: CloudBlobKind): Promise<number | null> {
    if (!Settings.cloud.authenticated) return null;
    const res = await fetch(new URL(`/v1/${kind}`, getCloudUrl()), {
        method: "HEAD",
        headers: { Authorization: await getCloudAuth() }
    });
    return res.ok ? Number(res.headers.get("etag")) : null;
}
