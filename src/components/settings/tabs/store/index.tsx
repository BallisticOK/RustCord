/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { CUSTOM_PLUGINS_SUPPORTED, PERMISSIONS, refreshCustomPlugins, setCustomPluginEnabled, useCustomPlugins } from "@api/CustomPlugins";
import { Settings } from "@api/Settings";
import { Button } from "@components/Button";
import { Card } from "@components/Card";
import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { Link } from "@components/Link";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { CustomPluginCard } from "@components/settings/tabs/plugins/CustomPluginsSection";
import { STORE_URL, StoreInstall, StoreKind, StoreListing } from "@shared/store";
import { classNameFactory } from "@utils/css";
import { classes } from "@utils/misc";
import { Select, showToast, TextInput, useEffect, useMemo, useState } from "@webpack/common";

const cl = classNameFactory("vc-store-");

const SUBMIT_URL = "https://rustcord.site/store/submit";

type Filter = "all" | StoreKind;
type Sort = "popular" | "new" | "name";

const pluginFileName = (id: string) => `store/${id}.plugin.js`;

async function fetchListings() {
    const res = await fetch(STORE_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`The store answered ${res.status}`);
    return (await res.json() as { items: StoreListing[]; }).items;
}

async function installItem(item: StoreListing) {
    const result = await RustCordNative.store.install(item.id);

    if (result.kind === "theme" && result.themeFile) {
        if (!Settings.enabledThemes.includes(result.themeFile)) Settings.enabledThemes = [...Settings.enabledThemes, result.themeFile];
        return;
    }

    await refreshCustomPlugins();
    // Asks the user to approve the plugin's permissions, then starts it
    await setCustomPluginEnabled(pluginFileName(item.id), true);
}

async function uninstallItem(install: StoreInstall) {
    if (install.kind === "plugin") {
        const fileName = pluginFileName(install.id);
        await setCustomPluginEnabled(fileName, false);
        delete Settings.customPlugins.plugins[fileName];
    } else {
        const themeFile = `store-${install.id}.theme.css`;
        Settings.enabledThemes = Settings.enabledThemes.filter(t => t !== themeFile);
    }
    await RustCordNative.store.uninstall(install.id);
    if (install.kind === "plugin") await refreshCustomPlugins();
}

function StoreCard({ item, installed, busy, onAction }: {
    item: StoreListing;
    installed?: StoreInstall;
    busy: boolean;
    onAction(action: "install" | "update" | "uninstall"): void;
}) {
    const outdated = installed && installed.version !== item.version;

    return (
        <Card className={cl("card")} defaultPadding>
            <div className={cl("card-header")}>
                <img className={cl("avatar")} src={item.author.avatar} alt="" />
                <div className={cl("card-title")}>
                    <Heading tag="h4">{item.name} <span className={cl("muted")}>v{item.version}</span></Heading>
                    <Paragraph className={cl("muted")}>
                        {item.kind === "theme" ? "Theme" : "Plugin"} by {item.author.name} · {item.installs} install{item.installs === 1 ? "" : "s"}
                    </Paragraph>
                </div>
            </div>

            <Paragraph className={Margins.top8}>{item.description}</Paragraph>

            {item.permissions.length > 0 && (
                <div className={classes(cl("chips"), Margins.top8)}>
                    {item.permissions.map(p => (
                        <span key={p} className={classes(cl("chip"), cl(`chip-${PERMISSIONS[p]?.risk ?? "high"}`))} title={PERMISSIONS[p]?.label ?? p}>{p}</span>
                    ))}
                    {item.network.length > 0 && <span className={cl("chip")} title="Sites it can connect to">{item.network.join(", ")}</span>}
                </div>
            )}

            <div className={classes(cl("actions"), Margins.top16)}>
                {!installed && <Button size="small" disabled={busy} onClick={() => onAction("install")}>{busy ? "Installing..." : "Install"}</Button>}
                {outdated && <Button size="small" variant="positive" disabled={busy} onClick={() => onAction("update")}>{busy ? "Updating..." : `Update to v${item.version}`}</Button>}
                {installed && <Button size="small" variant="dangerSecondary" disabled={busy} onClick={() => onAction("uninstall")}>Uninstall</Button>}
                {installed && !outdated && <span className={cl("installed")}>✓ Installed</span>}
                <Link className={cl("code-link")} href={`${STORE_URL}/${item.id}/code`}>View code</Link>
                {item.website && <Link className={cl("code-link")} href={item.website}>Website</Link>}
            </div>
        </Card>
    );
}

function StoreTab() {
    const [items, setItems] = useState<StoreListing[]>();
    const [error, setError] = useState<string>();
    const [installs, setInstalls] = useState<StoreInstall[]>([]);
    const [busy, setBusy] = useState<string>();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [sort, setSort] = useState<Sort>("popular");
    const customPlugins = useCustomPlugins();

    const loadInstalls = () => RustCordNative.store.installed().then(setInstalls);

    useEffect(() => {
        fetchListings().then(setItems, e => setError(String(e?.message ?? e)));
        loadInstalls();
    }, []);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = (items ?? []).filter(i =>
            (filter === "all" || i.kind === filter) &&
            (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q) || i.author.name.toLowerCase().includes(q))
        );
        if (sort === "new") list.sort((a, b) => b.updated - a.updated);
        else if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
        else list.sort((a, b) => b.installs - a.installs);
        return list;
    }, [items, query, filter, sort]);

    const updates = (items ?? []).filter(i => installs.some(x => x.id === i.id && x.version !== i.version));

    async function run(item: StoreListing, action: "install" | "update" | "uninstall") {
        setBusy(item.id);
        try {
            if (action === "uninstall") {
                const install = installs.find(i => i.id === item.id);
                if (install) await uninstallItem(install);
                showToast({ text: `Removed ${item.name}`, variant: "success" });
            } else {
                await installItem(item);
                showToast({ text: action === "update" ? `Updated ${item.name}` : `Installed ${item.name}`, variant: "success" });
            }
        } catch (e: any) {
            showToast({ text: String(e?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ""), variant: "critical" });
        } finally {
            setBusy(undefined);
            await loadInstalls();
        }
    }

    async function updateAll() {
        for (const item of updates) await run(item, "update");
    }

    if (!CUSTOM_PLUGINS_SUPPORTED) {
        return (
            <SettingsTab>
                <Card className={cl("banner")} defaultPadding>
                    <Heading tag="h3">The store needs the desktop app</Heading>
                    <Paragraph>Plugins from the store run in the RustCord desktop app. Install it from rustcord.site/download to use them.</Paragraph>
                </Card>
            </SettingsTab>
        );
    }

    const installedPlugins = customPlugins.filter(e => e.store);

    return (
        <SettingsTab>
            <Card className={classes(cl("banner"), Margins.bottom16)} defaultPadding>
                <Heading tag="h3">Plugins and themes from the community</Heading>
                <Paragraph>
                    Everything here was reviewed and signed before it went in, and plugins run in a sandbox that can only do what you allow.
                    Made something? <Link href={SUBMIT_URL}>Submit it on rustcord.site</Link>.
                </Paragraph>
            </Card>

            {updates.length > 0 && (
                <Card className={classes(cl("updates"), Margins.bottom16)} defaultPadding>
                    <Paragraph>{updates.length} update{updates.length === 1 ? "" : "s"} available: {updates.map(u => u.name).join(", ")}</Paragraph>
                    <Button size="small" variant="positive" disabled={!!busy} onClick={updateAll}>Update all</Button>
                </Card>
            )}

            <ErrorBoundary noop>
                <TextInput style={{ height: 40 }} placeholder="Search plugins and themes..." value={query} onChange={setQuery} />
            </ErrorBoundary>
            <div className={classes(cl("filters"), Margins.top8, Margins.bottom16)}>
                <Select
                    options={[
                        { label: "Plugins and themes", value: "all", default: true },
                        { label: "Plugins", value: "plugin" },
                        { label: "Themes", value: "theme" }
                    ]}
                    serialize={String}
                    select={setFilter}
                    isSelected={v => v === filter}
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

            {error && <Paragraph className={cl("error")}>Couldn't load the store: {error}</Paragraph>}
            {!items && !error && <Paragraph className={cl("muted")}>Loading the store...</Paragraph>}
            {items && shown.length === 0 && (
                <div className={cl("empty")}>
                    {items.length === 0 ? "The store is empty for now. Be the first to submit something!" : "Nothing matches that search."}
                </div>
            )}

            <div className={cl("grid")}>
                {shown.map(item => (
                    <StoreCard
                        key={item.id}
                        item={item}
                        installed={installs.find(i => i.id === item.id)}
                        busy={busy === item.id}
                        onAction={action => run(item, action)}
                    />
                ))}
            </div>

            {installedPlugins.length > 0 && (
                <>
                    <Heading tag="h3" className={classes(Margins.top20, Margins.bottom8)}>Your store plugins</Heading>
                    <Paragraph className={classes(cl("muted"), Margins.bottom8)}>Switch them on or off, change their settings, or see what they logged.</Paragraph>
                    <div className={cl("installed-list")}>
                        {installedPlugins.map(entry => <CustomPluginCard key={entry.fileName} entry={entry} />)}
                    </div>
                </>
            )}
        </SettingsTab>
    );
}

export default wrapTab(StoreTab, "Store");
