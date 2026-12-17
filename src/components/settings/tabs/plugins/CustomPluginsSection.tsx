/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CUSTOM_PLUGINS_SUPPORTED, CustomPluginEntry, missingApprovals, PERMISSIONS, reloadCustomPlugins, restartCustomPlugin, setCustomPluginEnabled, setCustomPluginSetting, setDevMode, SettingDef, useCustomPlugins } from "@api/CustomPlugins";
import { getSettingValues } from "@api/CustomPlugins/host";
import { useSettings } from "@api/Settings";
import { Button, TextButton } from "@components/Button";
import { Card } from "@components/Card";
import { CodeBlock } from "@components/CodeBlock";
import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { EmptyState, Group, Pill, Section, SettingRow, SwitchRow } from "@components/settings/Layout";
import { Switch } from "@components/Switch";
import { Modal, openModal, Select, TextInput, useState } from "@webpack/common";

import { cl } from ".";

export const CUSTOM_PLUGIN_DOCS_URL = "https://rustcord.site/docs";

function SettingField({ entry, def }: { entry: CustomPluginEntry; def: SettingDef; }) {
    const [value, setValue] = useState(() => getSettingValues(entry.instance!)[def.key]);
    const update = (v: unknown) => {
        setValue(v);
        setCustomPluginSetting(entry.fileName, def.key, v);
    };

    switch (def.type) {
        case "boolean":
            return <SwitchRow title={def.label} description={def.description} value={!!value} onChange={update} />;
        case "select":
            return (
                <SettingRow title={def.label} description={def.description} stacked>
                    <Select
                        options={def.options ?? []}
                        isSelected={v => v === value}
                        select={update}
                        serialize={String}
                        closeOnSelect
                    />
                </SettingRow>
            );
        default:
            return (
                <SettingRow title={def.label} description={def.description} stacked>
                    <TextInput
                        aria-label={def.label}
                        type={def.type === "number" ? "number" : "text"}
                        value={value == null ? "" : String(value)}
                        onChange={(v: string) => update(def.type === "number" ? Number(v) : v)}
                    />
                </SettingRow>
            );
    }
}

function openDetails(entry: CustomPluginEntry) {
    openModal(props => (
        <ErrorBoundary>
            <Modal {...props} title={entry.meta.name} subtitle={entry.meta.description} size="lg">
                <div className="vc-settings-tab">
                    {!!entry.instance?.settingsSchema.length && (
                        <Section title="Settings">
                            <Group>
                                {entry.instance.settingsSchema.map(def => <SettingField key={def.key} entry={entry} def={def} />)}
                            </Group>
                        </Section>
                    )}

                    <Section title="Permissions">
                        <Paragraph>
                            {entry.meta.permissions.length ? entry.meta.permissions.map(p => PERMISSIONS[p].label).join(" · ") : "None"}
                            {entry.meta.network.length ? ` · Sites: ${entry.meta.network.join(", ")}` : ""}
                        </Paragraph>
                    </Section>

                    <Section title="Console">
                        <CodeBlock
                            lang=""
                            content={entry.instance?.logs.map(l => `[${l.level}] ${l.text}`).join("\n") || "Nothing logged yet. Use console.log() in your plugin."}
                        />
                    </Section>
                </div>
            </Modal>
        </ErrorBoundary>
    ));
}

/** Whether the plugin is running or what went wrong, with its settings and a restart button */
export function CustomPluginStatus({ entry }: { entry: CustomPluginEntry; }) {
    const { customPlugins } = useSettings(["customPlugins.plugins.*"]);
    const enabled = !!customPlugins.plugins[entry.fileName]?.enabled;
    const missing = missingApprovals(entry);
    const needsApproval = enabled && (missing.permissions.length > 0 || missing.hosts.length > 0);
    const error = entry.loadError ?? (entry.instance?.status === "error" ? entry.instance.error : undefined);

    return (
        <div className={cl("custom-status")}>
            {needsApproval && (
                <Paragraph defaultColor={false} className={cl("custom-error")}>
                    This plugin now asks for more permissions. Switch it off and on again to review them.
                </Paragraph>
            )}
            {error && <Paragraph defaultColor={false} className={cl("custom-error")}>{error.slice(0, 600)}</Paragraph>}
            <div className={cl("custom-links")}>
                <TextButton variant="link" onClick={() => openDetails(entry)}>Settings and logs</TextButton>
                {enabled && <TextButton variant="link" onClick={() => restartCustomPlugin(entry.fileName)}>Restart plugin</TextButton>}
            </div>
        </div>
    );
}

function CustomPluginCard({ entry }: { entry: CustomPluginEntry; }) {
    const { customPlugins } = useSettings(["customPlugins.plugins.*"]);
    const { meta, fileName, instance, loadError } = entry;
    const status = loadError ? "error" : instance?.status ?? "stopped";

    return (
        <Card className={cl("custom-card")}>
            <div className={cl("custom-header")}>
                <div>
                    <Heading tag="h4">
                        {meta.name}{" "}
                        {status === "running" && <Pill variant="positive">Running</Pill>}
                        {status === "error" && <Pill variant="critical">Error</Pill>}
                        {status === "stopped" && <Pill>Off</Pill>}
                    </Heading>
                    <Paragraph defaultColor={false} className={cl("custom-file")}>v{meta.version} by {meta.author} · {fileName}</Paragraph>
                </div>
                <Switch
                    aria-label={`Use ${meta.name}`}
                    checked={!!customPlugins.plugins[fileName]?.enabled}
                    onChange={v => setCustomPluginEnabled(fileName, v)}
                />
            </div>

            {meta.description && <Paragraph>{meta.description}</Paragraph>}
            {meta.permissions.length > 0 && (
                <Paragraph defaultColor={false} className={cl("custom-file")}>Can: {meta.permissions.map(p => PERMISSIONS[p].label).join(" · ")}</Paragraph>
            )}
            <CustomPluginStatus entry={entry} />
        </Card>
    );
}

export function CustomPluginsSection() {
    const { customPlugins } = useSettings(["customPlugins.devMode"]);
    const entries = useCustomPlugins().filter(e => !e.store);

    if (!CUSTOM_PLUGINS_SUPPORTED) return null;

    const running = entries.filter(e => e.instance?.status === "running").length;

    return (
        <Group>
            <SwitchRow
                title="Plugin Dev Mode"
                description="Load your own plugins from the RustCord plugins folder. They run in a sandbox and only get the permissions you approve"
                value={customPlugins.devMode}
                onChange={setDevMode}
            />

            {customPlugins.devMode && (
                <div className={cl("dev-body")}>
                    <div className="vc-settings-buttons">
                        <Button size="small" onClick={() => RustCordNative.customPlugins.openFolder()}>Open plugins folder</Button>
                        <Button size="small" variant="secondary" onClick={() => reloadCustomPlugins()}>Reload plugins</Button>
                        <Button size="small" variant="secondary" onClick={() => RustCordNative.native.openExternal(CUSTOM_PLUGIN_DOCS_URL)}>How to make plugins</Button>
                    </div>

                    {entries.length
                        ? <>
                            <Paragraph>{entries.length} found, {running} running</Paragraph>
                            {entries.map(entry => <CustomPluginCard key={entry.fileName} entry={entry} />)}
                        </>
                        : (
                            <EmptyState title="No custom plugins yet">
                                <Paragraph>
                                    Put a file named <code>YourPlugin.plugin.js</code> in the plugins folder, then press Reload plugins.
                                </Paragraph>
                            </EmptyState>
                        )}
                </div>
            )}
        </Group>
    );
}
