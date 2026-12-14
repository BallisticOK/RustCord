/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addProfileBadge, BadgePosition, BadgeRarity, ProfileBadge, removeProfileBadge } from "@api/Badges";
import * as DataStore from "@api/DataStore";
import { importedFromVencord } from "@api/DataStore/vencordImport";
import { showNotification } from "@api/Notifications";
import { Settings, SettingsStore } from "@api/Settings";
import { authorizeCloud, getCloudAuth, getCloudUrl } from "@api/SettingsSync/cloudSetup";
import { Logger } from "@utils/Logger";
import { RUSTCORD_BADGE, RUSTCORD_BADGE_LARGE, RUSTCORD_FROM_VENCORD, RUSTCORD_FROM_VENCORD_LARGE } from "@utils/logo";
import { UserStore } from "@webpack/common";

// Everyone who signed in to RustCord Cloud and kept the badge switch on is listed by the Cloud server,
// so RustCord users can spot each other. Only RustCord draws these badges; Discord itself never sees them.

const logger = new Logger("CommunityBadges");
const PROMPT_KEY = "RustCord_badgePromptShown";

let rustcordUsers = new Set<string>();
let vencordUsers = new Set<string>();

export const RustCordUserBadge: ProfileBadge = {
    id: "rustcord_user_badge",
    description: "RustCord User",
    infoLabel: "RustCord",
    rarity: BadgeRarity.RARE,
    iconSrc: RUSTCORD_BADGE,
    largeIconSrc: RUSTCORD_BADGE_LARGE,
    position: BadgePosition.START,
    shouldShow: ({ userId }) => rustcordUsers.has(userId)
};

export const FromVencordBadge: ProfileBadge = {
    id: "rustcord_from_vencord_badge",
    description: "Switched from Vencord",
    infoLabel: "RustCord",
    rarity: BadgeRarity.RARE,
    iconSrc: RUSTCORD_FROM_VENCORD,
    largeIconSrc: RUSTCORD_FROM_VENCORD_LARGE,
    position: BadgePosition.START,
    shouldShow: ({ userId }) => vencordUsers.has(userId)
};

const badgeUrl = (path: string) => new URL(path, getCloudUrl()).toString();

interface CustomBadge {
    id: string;
    label: string;
    image: string;
    users: string[];
}

// Badges the RustCord owner hands out from the admin panel
let customBadges: ProfileBadge[] = [];

function setCustomBadges(list: CustomBadge[]) {
    customBadges.forEach(removeProfileBadge);
    customBadges = list
        .filter(b => /^https:\/\//.test(b.image))
        .map(b => {
            const users = new Set(b.users);
            return {
                id: `rustcord_custom_${b.id}`,
                description: b.label,
                infoLabel: "RustCord",
                iconSrc: b.image,
                position: BadgePosition.START,
                shouldShow: ({ userId }) => users.has(userId)
            } satisfies ProfileBadge;
        });
    customBadges.forEach(addProfileBadge);
}

export async function loadCommunityBadges() {
    try {
        const res = await fetch(badgeUrl("/v1/badges"));
        if (!res.ok) throw new Error(`Cloud answered ${res.status}`);
        const list: { rustcord: string[]; vencord: string[]; custom?: CustomBadge[]; } = await res.json();
        rustcordUsers = new Set(list.rustcord);
        vencordUsers = new Set(list.vencord);
        setCustomBadges(list.custom ?? []);
    } catch (e) {
        logger.warn("Couldn't load RustCord user badges", e);
    }
}

// Adds or removes your own badge on the Cloud server to match the setting
export async function syncMyBadge() {
    if (!Settings.cloud.authenticated || !UserStore.getCurrentUser()) return;

    const on = Settings.rustcordBadge;
    try {
        const res = await fetch(badgeUrl("/v1/badges/me"), {
            method: on ? "PUT" : "DELETE",
            headers: { Authorization: await getCloudAuth(), "Content-Type": "application/json" },
            body: on ? JSON.stringify({ vencord: Settings.cameFromVencord }) : undefined
        });
        if (!res.ok) throw new Error(`Cloud answered ${res.status}`);
        await loadCommunityBadges();
    } catch (e) {
        logger.warn("Couldn't update your RustCord badge", e);
    }
}

// Asks once, for people who haven't signed in to Cloud, whether they want the badge
async function maybePromptForBadge() {
    if (Settings.cloud.authenticated || !Settings.rustcordBadge || IS_REPORTER) return;
    if (await DataStore.get(PROMPT_KEY)) return;
    await DataStore.set(PROMPT_KEY, true);

    showNotification({
        title: "Get your RustCord badge",
        body: "Sign in to RustCord Cloud with Discord and other RustCord users will see a RustCord badge on your profile. Click here to sign in.",
        permanent: true,
        onClick: () => authorizeCloud()
    });
}

let started = false;

export function startCommunityBadges() {
    if (importedFromVencord && !Settings.cameFromVencord) Settings.cameFromVencord = true;

    loadCommunityBadges();
    if (started) return;
    started = true;

    // Wait for Discord to connect (for the user id) and for the welcome screen to finish
    setTimeout(() => {
        syncMyBadge();
        maybePromptForBadge();
    }, 20_000);

    SettingsStore.addChangeListener("rustcordBadge", () => syncMyBadge());
    SettingsStore.addChangeListener("cloud.authenticated", () => syncMyBadge());
}
