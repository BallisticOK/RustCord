/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { CUSTOM_PLUGINS_SUPPORTED, PERMISSIONS } from "@api/CustomPlugins";
import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { fetchListings, installError, installItem } from "@components/settings/tabs/store";
import { Message } from "@rustcord/discord-types";
import { StoreKind, StoreListing } from "@shared/store";
import { Devs } from "@utils/constants";
import { classNameFactory } from "@utils/css";
import { confirmAction } from "@utils/discord";
import { useAwaiter } from "@utils/react";
import definePlugin from "@utils/types";
import { showToast, useState } from "@webpack/common";

const cl = classNameFactory("vc-addon-links-");

const LINK = /https:\/\/rustcord\.site\/(themes|plugins\/community)\/([\w-]+)/g;
const MAX_CARDS = 3;
const CACHE_MS = 5 * 60_000;

let cache: { listings: Promise<StoreListing[]>; loadedAt: number; } | undefined;

function getListings() {
    if (!cache || Date.now() - cache.loadedAt > CACHE_MS) {
        cache = { listings: fetchListings(), loadedAt: Date.now() };
        cache.listings.catch(() => cache = undefined);
    }
    return cache.listings;
}

async function loadAddon(kind: StoreKind, id: string) {
    const [listings, installs] = await Promise.all([getListings(), RustCordNative.store.installed()]);
    return {
        listing: listings.find(l => l.id === id && l.kind === kind),
        isInstalled: installs.some(i => i.id === id)
    };
}

function AddonCard({ kind, id }: { kind: StoreKind; id: string; }) {
    const [revision, setRevision] = useState(0);
    const [isInstalling, setIsInstalling] = useState(false);
    const [addon] = useAwaiter(() => loadAddon(kind, id), { fallbackValue: null, deps: [kind, id, revision], onError() { } });

    if (!addon?.listing) return null;
    const { listing, isInstalled } = addon;

    async function install() {
        // Plugins ask for approval themselves, with everything they want to be allowed to do
        if (kind === "theme" && !await confirmAction({
            title: `Install ${listing.name}?`,
            subtitle: `A community theme by ${listing.author.name}. It's switched on right away, and you can remove it in the Themes settings.`,
            confirmText: "Install",
            cancelText: "Cancel"
        })) return;

        setIsInstalling(true);
        try {
            await installItem(listing, false);
            showToast({ text: `Installed ${listing.name}`, variant: "success" });
        } catch (e) {
            showToast({ text: installError(e), variant: "critical" });
        } finally {
            setIsInstalling(false);
            setRevision(r => r + 1);
        }
    }

    return (
        <Card className={cl("card")}>
            <Heading tag="h4">{listing.name}</Heading>
            <Paragraph size="sm" className={cl("muted")}>Community {kind} by {listing.author.name}</Paragraph>
            <Paragraph>{listing.description}</Paragraph>
            {listing.permissions.length > 0 && (
                <Paragraph size="sm" className={cl("muted")}>
                    It can: {listing.permissions.map(p => PERMISSIONS[p]?.label ?? p).join(", ")}
                </Paragraph>
            )}
            <div>
                <Button size="small" disabled={isInstalled || isInstalling} onClick={install}>
                    {isInstalled ? "Installed" : isInstalling ? "Installing..." : "Install"}
                </Button>
            </div>
        </Card>
    );
}

export default definePlugin({
    name: "AddonLinks",
    description: "Share community plugins and themes in chat. Links to them on rustcord.site get a card with an Install button",
    tags: ["Chat", "Customisation"],
    authors: [Devs.BallisticOK],
    enabledByDefault: true,

    renderMessageAccessory(props) {
        const message: Message = props.message;
        if (!CUSTOM_PLUGINS_SUPPORTED || !message.content?.includes("https://rustcord.site/")) return null;

        const addons = new Map<string, { kind: StoreKind; id: string; }>();
        for (const [url, page, id] of message.content.matchAll(LINK))
            addons.set(url, { kind: page === "themes" ? "theme" : "plugin", id });
        if (!addons.size) return null;

        return (
            <div className={cl("list")}>
                {[...addons].slice(0, MAX_CARDS).map(([url, addon]) => <AddonCard key={url} {...addon} />)}
            </div>
        );
    }
});
