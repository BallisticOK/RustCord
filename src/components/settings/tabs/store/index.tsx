/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { CUSTOM_PLUGINS_SUPPORTED, CustomPluginEntry, PERMISSIONS, refreshCustomPlugins, setCustomPluginEnabled, useCustomPlugins } from "@api/CustomPlugins";
import { Settings, useSettings } from "@api/Settings";
import { Button, LinkButton, TextButton } from "@components/Button";
import { Card } from "@components/Card";
import { Heading } from "@components/Heading";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { EmptyState, Notice, Pill, Section } from "@components/settings/Layout";
import { CustomPluginStatus } from "@components/settings/tabs/plugins/CustomPluginsSection";
import { Switch } from "@components/Switch";
import { STORE_URL, StoreInstall, StoreKind, StoreListing } from "@shared/store";
import { classNameFactory } from "@utils/css";
import { confirmAction, copyWithToast } from "@utils/discord";
import { pluralise } from "@utils/misc";
import { Select, showToast, useEffect, useState } from "@webpack/common";

const cl = classNameFactory("vc-store-");

const SITE = "https://rustcord.site";
const COMMUNITY_PAGES: Record<StoreKind, string> = {
    plugin: `${SITE}/plugins/community`,
    theme: `${SITE}/themes`
};

type Action = "install" | "update" | "uninstall";
type Sort = "popular" | "new" | "name";
type Show = "all" | "installed" | "updates";

interface CatalogueItem {
    id: string;
    name: string;
    /** Missing when it was taken down, or the list couldn't be loaded */
    listing?: StoreListing;
    install?: StoreInstall;
}

const pluginFileName = (id: string) => `store/${id}.plugin.js`;
export const themeFileName = (id: string) => `store-${id}.theme.css`;

// Shown straight away when the page is opened again, while a fresh copy loads
let cachedListings: StoreListing[] | undefined;

export async function fetchListings() {
    const res = await fetch(STORE_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`The server answered ${res.status}`);
    return cachedListings = (await res.json() as { items: StoreListing[]; }).items;
}

function setThemeEnabled(id: string, enabled: boolean) {
    const others = Settings.enabledThemes.filter(t => t !== themeFileName(id));
    Settings.enabledThemes = enabled ? [...others, themeFileName(id)] : others;
}

export async function installItem({ id, kind }: StoreListing, isUpdate: boolean) {
    await RustCordNative.store.install(id);
    if (kind === "plugin") await refreshCustomPlugins();
    // An update leaves it on or off, like it was
    if (isUpdate) return;

    if (kind === "theme") setThemeEnabled(id, true);
    // Asks the user to approve the plugin's permissions, then starts it
    else await setCustomPluginEnabled(pluginFileName(id), true);
}

export const installError = (e: any) => String(e?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

async function uninstallItem({ id, kind }: StoreInstall) {
    if (kind === "theme") {
        setThemeEnabled(id, false);
        await RustCordNative.store.uninstall(id);
        return;
    }

    await setCustomPluginEnabled(pluginFileName(id), false);
    delete Settings.customPlugins.plugins[pluginFileName(id)];
    await RustCordNative.store.uninstall(id);
    await refreshCustomPlugins();
}

const hasUpdate = ({ listing, install }: CatalogueItem) => !!listing && !!install && listing.version !== install.version;

function matches({ name, listing }: CatalogueItem, query: string) {
    return [name, listing?.description, listing?.author.name].some(s => s?.toLowerCase().includes(query));
}

const Sorters: Record<Sort, (a: CatalogueItem, b: CatalogueItem) => number> = {
    popular: (a, b) => (b.listing?.installs ?? 0) - (a.listing?.installs ?? 0),
    new: (a, b) => (b.listing?.updated ?? 0) - (a.listing?.updated ?? 0),
    name: (a, b) => a.name.localeCompare(b.name)
};

interface CommunityCardProps {
    kind: StoreKind;
    item: CatalogueItem;
    enabled: boolean;
    plugin?: CustomPluginEntry;
    running?: Action;
    disabled: boolean;
    onAction(action: Action): void;
}

function CommunityCard({ kind, item, enabled, plugin, running, disabled, onAction }: CommunityCardProps) {
    const { id, name, listing, install } = item;
    const outdated = hasUpdate(item);

    return (
        <Card className={cl("card")}>
            <div className={cl("card-header")}>
                {listing && <img className={cl("avatar")} src={listing.author.avatar} alt="" />}
                <div className={cl("card-title")}>
                    <Heading tag="h4">{name}</Heading>
                    <Paragraph className={cl("muted")} defaultColor={false}>
                        {listing ? `${listing.author.name} · ${pluralise(listing.installs, "install")}` : `Version ${install!.version}`}
                    </Paragraph>
                </div>
                {install && (
                    <Switch
                        aria-label={`Use ${name}`}
                        checked={enabled}
                        disabled={disabled}
                        onChange={v => kind === "theme" ? setThemeEnabled(id, v) : setCustomPluginEnabled(pluginFileName(id), v)}
                    />
                )}
            </div>

            {install && (
                <div className={cl("chips")}>
                    <Pill variant={enabled ? "positive" : undefined}>{enabled ? "On" : "Off"}</Pill>
                    {outdated && <Pill variant="warning">Version {listing!.version} is out</Pill>}
                </div>
            )}

            <Paragraph>{listing?.description ?? "Its details aren't available right now. You can keep using it or remove it."}</Paragraph>

            {!!listing?.permissions.length && (
                <ul className={cl("permissions")} aria-label="What it can do">
                    {listing.permissions.map(p => <li key={p}>{PERMISSIONS[p]?.label ?? p}</li>)}
                    {listing.network.length > 0 && <li>Sites: {listing.network.join(", ")}</li>}
                </ul>
            )}

            {plugin && <CustomPluginStatus entry={plugin} />}

            <div className={cl("actions")}>
                {!install && (
                    <Button size="small" disabled={disabled} onClick={() => onAction("install")}>
                        {running === "install" ? "Installing..." : "Install"}
                    </Button>
                )}
                {outdated && (
                    <Button size="small" disabled={disabled} onClick={() => onAction("update")}>
                        {running === "update" ? "Updating..." : "Update"}
                    </Button>
                )}
                {install && (
                    <Button size="small" variant="dangerSecondary" disabled={disabled} onClick={() => onAction("uninstall")}>
                        {running === "uninstall" ? "Removing..." : "Remove"}
                    </Button>
                )}
                {listing && (
                    <div className={cl("links")}>
                        <Link href={`${COMMUNITY_PAGES[kind]}/${id}`}>{kind === "theme" ? "Preview" : "Details"}</Link>
                        <Link href={`${STORE_URL}/${id}/code`}>Code</Link>
                        <TextButton variant="link" onClick={() => copyWithToast(`${COMMUNITY_PAGES[kind]}/${id}`, "Link copied. Paste it in a chat to share it")}>Share</TextButton>
                        {listing.website && <Link href={listing.website}>Website</Link>}
                    </div>
                )}
            </div>
        </Card>
    );
}

/** Reviewed, signed plugins or themes from rustcord.site */
export function CommunityCatalogue({ kind, query }: { kind: StoreKind; query: string; }) {
    const [listings, setListings] = useState(cachedListings);
    const [error, setError] = useState<string>();
    const [installs, setInstalls] = useState<StoreInstall[]>([]);
    const [running, setRunning] = useState<{ id: string; action: Action; }>();
    const [show, setShow] = useState<Show>("all");
    const [sort, setSort] = useState<Sort>("popular");
    const { enabledThemes, customPlugins } = useSettings(["enabledThemes", "customPlugins.plugins.*"]);
    const pluginEntries = useCustomPlugins();

    const loadInstalls = () => RustCordNative.store.installed().then(setInstalls);

    function loadListings() {
        setError(undefined);
        fetchListings().then(setListings, e => setError(String(e?.message ?? e)));
    }

    useEffect(() => {
        if (!CUSTOM_PLUGINS_SUPPORTED) return;
        loadListings();
        loadInstalls();
    }, []);

    if (!CUSTOM_PLUGINS_SUPPORTED) {
        return (
            <Notice
                title={`Community ${kind}s need the desktop app`}
                actions={<LinkButton size="small" href={COMMUNITY_PAGES[kind]}>See them on rustcord.site</LinkButton>}
            >
                <Paragraph>You can install them from here in the RustCord desktop app.</Paragraph>
            </Notice>
        );
    }

    const items: CatalogueItem[] = (listings ?? [])
        .filter(l => l.kind === kind)
        .map(l => ({ id: l.id, name: l.name, listing: l, install: installs.find(i => i.id === l.id) }));
    for (const install of installs) {
        if (install.kind === kind && !items.some(i => i.id === install.id)) items.push({ id: install.id, name: install.name, install });
    }

    const updates = items.filter(hasUpdate);
    const shown = items
        .filter(i => show === "all" || (show === "installed" ? i.install : hasUpdate(i)))
        .filter(i => matches(i, query.trim().toLowerCase()))
        // The ones you have come first
        .sort((a, b) => Number(!!b.install) - Number(!!a.install) || Sorters[sort](a, b));

    const isEnabled = (id: string) => kind === "theme"
        ? enabledThemes.includes(themeFileName(id))
        : !!customPlugins.plugins[pluginFileName(id)]?.enabled;

    async function run(item: CatalogueItem, action: Action) {
        if (action === "uninstall" && !await confirmAction({
            title: `Remove ${item.name}?`,
            subtitle: kind === "plugin" ? "This also deletes the settings you chose for it." : "You can install it again later.",
            confirmText: "Remove",
            cancelText: "Cancel"
        })) return;

        setRunning({ id: item.id, action });
        try {
            if (action === "uninstall") await uninstallItem(item.install!);
            else await installItem(item.listing!, action === "update");

            const done = { install: "Installed", update: "Updated", uninstall: "Removed" }[action];
            showToast({ text: `${done} ${item.name}`, variant: "success" });
        } catch (e: any) {
            showToast({ text: installError(e), variant: "critical" });
        } finally {
            setRunning(undefined);
            await loadInstalls();
        }
    }

    async function updateAll() {
        for (const item of updates) await run(item, "update");
    }

    function renderList() {
        if (shown.length) {
            return (
                <div className="vc-settings-grid">
                    {shown.map(item => (
                        <CommunityCard
                            key={item.id}
                            kind={kind}
                            item={item}
                            enabled={isEnabled(item.id)}
                            plugin={item.install && pluginEntries.find(e => e.fileName === pluginFileName(item.id))}
                            running={running?.id === item.id ? running.action : undefined}
                            disabled={!!running}
                            onAction={action => run(item, action)}
                        />
                    ))}
                </div>
            );
        }

        if (!listings) return error ? null : <EmptyState title={`Loading community ${kind}s...`} />;
        if (!items.length) return <EmptyState title="Nothing here yet"><Paragraph>Be the first to share a {kind}!</Paragraph></EmptyState>;
        if (show === "updates" && !updates.length) return <EmptyState title="Everything is up to date" />;
        if (show === "installed" && !query) return <EmptyState title={`You haven't installed any community ${kind}s`} />;
        return <EmptyState title={`No community ${kind}s match`}><Paragraph>Try another search or filter.</Paragraph></EmptyState>;
    }

    return (
        <Section
            title={`From rustcord.site${listings ? ` (${items.length})` : ""}`}
            description={<>
                {kind === "theme"
                    ? "Each theme is reviewed and signed before it's listed. "
                    : "Each plugin is reviewed and signed before it's listed, and runs in a sandbox that can only do what you allow. "}
                <Link href={`${SITE}/store/submit?kind=${kind}`}>Share your own</Link>
            </>}
        >
            {updates.length > 0 && (
                <Notice
                    title={`${pluralise(updates.length, "update")} available`}
                    actions={<Button size="small" disabled={!!running} onClick={updateAll}>Update all</Button>}
                >
                    <Paragraph>{updates.map(u => u.name).join(", ")}</Paragraph>
                </Notice>
            )}

            {error && (
                <Notice
                    variant="danger"
                    title={`Couldn't load community ${kind}s`}
                    actions={<Button size="small" variant="secondary" onClick={loadListings}>Try again</Button>}
                >
                    <Paragraph>{error}. The ones you installed still work.</Paragraph>
                </Notice>
            )}

            <div className="vc-settings-toolbar">
                <Select
                    options={[
                        { label: `All community ${kind}s`, value: "all", default: true },
                        { label: "Installed", value: "installed" },
                        { label: "Updates available", value: "updates" }
                    ]}
                    serialize={String}
                    select={setShow}
                    isSelected={v => v === show}
                    closeOnSelect
                />
                <Select
                    options={[
                        { label: "Most installed", value: "popular", default: true },
                        { label: "Recently updated", value: "new" },
                        { label: "Name", value: "name" }
                    ]}
                    serialize={String}
                    select={setSort}
                    isSelected={v => v === sort}
                    closeOnSelect
                />
            </div>

            {renderList()}
        </Section>
    );
}
