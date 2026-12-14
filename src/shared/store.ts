/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/** The plugin and theme store on RustCord Cloud */
export const STORE_URL = "https://cloud.rustcord.site/v1/store";

/**
 * Ed25519 public key of the store. Only plugins and themes signed with the matching private key,
 * which happens when the owner approves them, can be installed from the store.
 */
export const STORE_PUBLIC_KEY = "hpXuJCfDjjGTXVQPGBOt9+0A7FshRqA4k37jY1kzbU0=";

/** The exact text the store signs for each approved release */
export const storeSignedMessage = (id: string, kind: string, version: string, sha256: string) =>
    `rustcord-store:v1:${id}:${kind}:${version}:${sha256}`;

export type StoreKind = "plugin" | "theme";

export interface StoreListing {
    id: string;
    kind: StoreKind;
    author: { id: string; name: string; avatar: string; };
    name: string;
    description: string;
    version: string;
    website?: string;
    permissions: string[];
    network: string[];
    sha256: string;
    signature: string;
    size: number;
    updated: number;
    installs: number;
}

/** Saved next to each installed store file, so it can be checked again on every start */
export interface StoreInstall {
    id: string;
    kind: StoreKind;
    name: string;
    version: string;
    sha256: string;
    signature: string;
}

export const STORE_ID_PATTERN = /^[a-z0-9-]{2,40}$/;
