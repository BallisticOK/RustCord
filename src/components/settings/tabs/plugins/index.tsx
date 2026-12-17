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

import "./styles.css";

import * as DataStore from "@api/DataStore";
import { isPluginEnabled } from "@api/PluginManager";
import { useSettings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { Disclosure, EmptyState, Group, Notice, SearchField, Section, SettingsTabs } from "@components/settings/Layout";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { CommunityCatalogue } from "@components/settings/tabs/store";
import { ChangeList } from "@utils/ChangeList";
import { Devs } from "@utils/constants";
import { classNameFactory } from "@utils/css";
import { isTruthy } from "@utils/guards";
import { Logger } from "@utils/Logger";
import { PluginTarget } from "@utils/pluginTargets";
import { promptToRestart } from "@utils/promptToRestart";
import { useAwaiter, useCleanupEffect } from "@utils/react";
import { PluginTag, PluginTags } from "@utils/types";
import { lodash, React, SearchableSelect, Select, useMemo, useRef, useState } from "@webpack/common";
import { JSX } from "react";

import Plugins, { ExcludedPlugins, PluginMeta } from "~plugins";

import { CustomPluginsSection } from "./CustomPluginsSection";
import { PluginCard } from "./PluginCard";
import { UIElementsButton } from "./UIElements";

export const cl = classNameFactory("vc-plugins-");
export const logger = new Logger("PluginSettings", "#a6d189");

const enum SearchStatus {
    ALL,
    FAVORITES,
    ENABLED,
    DISABLED,
    NEW,
    USER_PLUGINS,
    API_PLUGINS
}

function ExcludedPluginsList({ search }: { search: string; }) {
    const matchingExcludedPlugins = search
        ? Object.entries(ExcludedPlugins)
            .filter(([name]) => name.toLowerCase().includes(search))
        : [];

    const ExcludedReasons: Record<PluginTarget, string> = {
        desktop: "Discord Desktop app or Vesktop",
        discordDesktop: "Discord Desktop app",
        vesktop: "Vesktop app",
        web: "Vesktop app and the Web version of Discord",
        dev: "Developer version of RustCord",
        browser: "Web Browser version of RustCord"
    };

    return (
        <EmptyState title="No plugins match">
            {matchingExcludedPlugins.length
                ? matchingExcludedPlugins.map(([name, reason]) => (
                    <Paragraph key={name}><b>{name}</b> is only available on the {ExcludedReasons[reason]}</Paragraph>
                ))
                : <Paragraph>Try another search or filter.</Paragraph>
            }
        </EmptyState>
    );
}

const enum PluginsView {
    BUILT_IN,
    COMMUNITY
}

/** Built-in means BallisticOK made it (or worked on it). Everything else came from the community, Vencord's contributors included. */
export const isBuiltInPlugin = (p: { authors?: { id: unknown; }[]; }) =>
    !!p.authors?.some(a => String(a.id) === String(Devs.BallisticOK.id));

function PluginSettings({ scope }: { scope: PluginsView; }) {
    const settings = useSettings();
    const changeRef = useRef<ChangeList<string>>(null);
    const changes = changeRef.current ??= new ChangeList<string>();

    useCleanupEffect(() => {
        if (changes.hasChanges)
            promptToRestart("reload", {
                children: <>
                    <Heading>The following plugins require a restart:</Heading>
                    <Paragraph>{Array.from(changes, k => k.split(".")[0]).join(", ")}</Paragraph>
                </>
            });
    }, []);

    const depMap = useMemo(() => {
        const o = {} as Record<string, string[]>;
        for (const plugin in Plugins) {
            const deps = Plugins[plugin].dependencies;
            if (deps) {
                for (const dep of deps) {
                    o[dep] ??= [];
                    o[dep].push(plugin);
                }
            }
        }
        return o;
    }, []);

    const sortedPlugins = useMemo(() =>
        Object.values(Plugins).sort((a, b) => a.name.localeCompare(b.name)),
        []
    )
        .toSorted((a, b) => Number(settings.plugins[b.name]?.isFavorite ?? false) - Number(settings.plugins[a.name]?.isFavorite ?? false));

    const hasUserPlugins = useMemo(() => !IS_STANDALONE && Object.values(PluginMeta).some(m => m.userPlugin), []);

    const [searchValue, setSearchValue] = useState({ value: "", tags: [] as PluginTag[], status: SearchStatus.ALL });

    const search = searchValue.value.toLowerCase();
    const onSearch = (query: string) => setSearchValue(prev => ({ ...prev, value: query }));

    const pluginFilter = (plugin: typeof Plugins[keyof typeof Plugins]) => {
        const { status, tags } = searchValue;

        switch (status) {
            case SearchStatus.FAVORITES:
                if (!settings.plugins[plugin.name]?.isFavorite) return false;
                break;
            case SearchStatus.DISABLED:
                if (isPluginEnabled(plugin.name)) return false;
                break;
            case SearchStatus.ENABLED:
                if (!isPluginEnabled(plugin.name)) return false;
                break;
            case SearchStatus.NEW:
                if (!newPlugins?.includes(plugin.name)) return false;
                break;
            case SearchStatus.USER_PLUGINS:
                if (!PluginMeta[plugin.name]?.userPlugin) return false;
                break;
            case SearchStatus.API_PLUGINS:
                if (!plugin.name.endsWith("API")) return false;
                break;
        }

        if (tags.length && tags.some(t => !plugin.tags?.includes(t))) return false;

        if (!search.length) return true;

        return (
            plugin.name.toLowerCase().includes(search) ||
            plugin.name.match(/[A-Z]/g)?.join("").toLowerCase().includes(search) || // acronyms like BF for BetterFolders
            plugin.description.toLowerCase().includes(search) ||
            plugin.searchTerms?.some(t => t.toLowerCase().includes(search))
        );
    };

    const [newPlugins] = useAwaiter(() => DataStore.get("RustCord_existingPlugins").then((cachedPlugins: Record<string, number> | undefined) => {
        const now = Date.now() / 1000;
        const existingTimestamps: Record<string, number> = {};
        const sortedPluginNames = Object.values(sortedPlugins).map(plugin => plugin.name);

        const newPlugins: string[] = [];
        for (const { name: p } of sortedPlugins) {
            const time = existingTimestamps[p] = cachedPlugins?.[p] ?? now;
            if ((time + 60 * 60 * 24 * 2) > now) {
                newPlugins.push(p);
            }
        }
        DataStore.set("RustCord_existingPlugins", existingTimestamps);

        return lodash.isEqual(newPlugins, sortedPluginNames) ? [] : newPlugins;
    }));

    const plugins = [] as JSX.Element[];
    const requiredPlugins = [] as JSX.Element[];

    const showApi = searchValue.status === SearchStatus.API_PLUGINS;
    for (const p of sortedPlugins) {
        if (p.hidden || (!p.settings && p.name.endsWith("API") && !showApi))
            continue;

        if (isBuiltInPlugin(p) !== (scope === PluginsView.BUILT_IN)) continue;
        if (!pluginFilter(p)) continue;

        const isRequired = p.required || p.isDependency || depMap[p.name]?.some(d => settings.plugins[d].enabled);

        if (isRequired) {
            const reason = p.required || !depMap[p.name]
                ? "RustCord needs this plugin to work."
                : `Needed by ${depMap[p.name].filter(d => settings.plugins[d].enabled).join(", ")}.`;

            requiredPlugins.push(
                <PluginCard
                    onRestartNeeded={(name, key) => changes.handleChange(`${name}.${key}`)}
                    disabled={true}
                    plugin={p}
                    footer={<Paragraph defaultColor={false} className="vc-settings-muted" size="xs">{reason}</Paragraph>}
                    key={p.name}
                />
            );
        } else {
            plugins.push(
                <PluginCard
                    onRestartNeeded={(name, key) => changes.handleChange(`${name}.${key}`)}
                    disabled={false}
                    plugin={p}
                    isNew={newPlugins?.includes(p.name)}
                    key={p.name}
                />
            );
        }
    }

    const isBuiltIn = scope === PluginsView.BUILT_IN;
    const isFiltering = !!search || !!searchValue.tags.length || searchValue.status !== SearchStatus.ALL;

    return (
        <>
            {changes.hasChanges && (
                <Notice
                    variant="warning"
                    title="Restart needed"
                    actions={<Button size="small" onClick={() => location.reload()}>Restart now</Button>}
                >
                    <Paragraph>To finish changing {[...new Set(Array.from(changes, k => k.split(".")[0]))].join(", ")}.</Paragraph>
                </Notice>
            )}

            <SearchField
                label={isBuiltIn ? "Search built-in plugins" : "Search community plugins"}
                value={searchValue.value}
                onChange={onSearch}
                autoFocus
            />

            {!isBuiltIn && (
                <ErrorBoundary>
                    <CommunityCatalogue kind="plugin" query={searchValue.value} />
                </ErrorBoundary>
            )}

            {!isBuiltIn && (
                <ErrorBoundary noop>
                    <CustomPluginsSection />
                </ErrorBoundary>
            )}

            <Group>
                <UIElementsButton />
            </Group>

            <Section
                title={`${isBuiltIn ? "Made for RustCord" : "Included with RustCord"} (${plugins.length})`}
                description={isBuiltIn
                    ? "Plugins made by BallisticOK for RustCord."
                    : "Made by the community, mostly Vencord's contributors. Open a plugin to see who made it."}
            >
                <ErrorBoundary noop>
                    <div className="vc-settings-toolbar">
                        <Select
                            options={[
                                { label: "All plugins", value: SearchStatus.ALL, default: true },
                                { label: "Favourites", value: SearchStatus.FAVORITES },
                                { label: "Switched on", value: SearchStatus.ENABLED },
                                { label: "Switched off", value: SearchStatus.DISABLED },
                                { label: "New", value: SearchStatus.NEW },
                                hasUserPlugins && { label: "UserPlugins", value: SearchStatus.USER_PLUGINS },
                                { label: "API plugins", value: SearchStatus.API_PLUGINS },
                            ].filter(isTruthy)}
                            serialize={String}
                            select={status => setSearchValue(prev => ({ ...prev, status }))}
                            isSelected={v => v === searchValue.status}
                            closeOnSelect={true}
                            placeholder="Filter by Type"
                        />
                        <SearchableSelect
                            options={PluginTags.map(tag => ({ label: tag, value: tag }))}
                            value={searchValue.tags}
                            onChange={tags => setSearchValue(prev => ({ ...prev, tags }))}
                            closeOnSelect={false}
                            placeholder="Any tag"
                            multi
                        />
                    </div>
                </ErrorBoundary>

                {plugins.length
                    ? <div className="vc-settings-grid">{plugins}</div>
                    : !requiredPlugins.length && <ExcludedPluginsList search={search} />
                }
            </Section>

            {requiredPlugins.length > 0 && (
                <Disclosure key={String(isFiltering)} title={`Always on (${requiredPlugins.length})`} open={isFiltering}>
                    <Paragraph>These can't be switched off, because RustCord or another plugin needs them.</Paragraph>
                    <div className="vc-settings-grid">{requiredPlugins}</div>
                </Disclosure>
            )}
        </>
    );
}

/** Built-in plugins and community plugins, as two tabs of one page. */
function PluginsPage() {
    const [view, setView] = useState(PluginsView.BUILT_IN);

    return (
        <SettingsTab>
            <SettingsTabs<PluginsView>
                tabs={[
                    { id: PluginsView.BUILT_IN, label: "Built-in" },
                    { id: PluginsView.COMMUNITY, label: "Community" }
                ]}
                selected={view}
                onSelect={setView}
            />

            {/* One instance for both tabs, so the "restart needed" prompt only fires when leaving the page */}
            <PluginSettings scope={view} />
        </SettingsTab>
    );
}

export default wrapTab(PluginsPage, "Plugins");
