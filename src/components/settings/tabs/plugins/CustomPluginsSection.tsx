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
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { Switch } from "@components/Switch";
import { classes } from "@utils/misc";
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
            return <FormSwitch title={def.label} description={def.description} value={!!value} onChange={update} />;
        case "select":
            return (
                <div className={Margins.bottom16}>
                    <Heading tag="h5" className={Margins.bottom8}>{def.label}</Heading>
                    <Select
                        options={def.options ?? []}
                        isSelected={v => v === value}
                        select={update}
                        serialize={String}
                        closeOnSelect
                    />
                    {def.description && <Paragraph className={Margins.top8}>{def.description}</Paragraph>}
                </div>
            );
        default:
            return (
                <div className={Margins.bottom16}>
                    <Heading tag="h5" className={Margins.bottom8}>{def.label}</Heading>
                    <TextInput
                        type={def.type === "number" ? "number" : "text"}
                        value={value == null ? "" : String(value)}
                        onChange={(v: string) => update(def.type === "number" ? Number(v) : v)}
                    />
                    {def.description && <Paragraph className={Margins.top8}>{def.description}</Paragraph>}
                </div>
            );
    }
}

function openDetails(entry: CustomPluginEntry) {
    openModal(props => (
        <ErrorBoundary>
            <Modal {...props} title={entry.meta.name} size="lg">
                <Paragraph className={Margins.bottom16}>{entry.meta.description || "No description."}</Paragraph>

                {!!entry.instance?.settingsSchema.length && (
                    <>
                        <Heading tag="h4" className={Margins.bottom8}>Settings</Heading>
                        {entry.instance.settingsSchema.map(def => <SettingField key={def.key} entry={entry} def={def} />)}
                    </>
                )}

                <Heading tag="h4" className={Margins.bottom8}>Permissions</Heading>
                <Paragraph className={Margins.bottom16}>
                    {entry.meta.permissions.length ? entry.meta.permissions.map(p => PERMISSIONS[p].label).join(" · ") : "None"}
                    {entry.meta.network.length ? ` · Sites: ${entry.meta.network.join(", ")}` : ""}
                </Paragraph>

                <Heading tag="h4" className={Margins.bottom8}>Console</Heading>
                <CodeBlock
                    lang=""
                    content={entry.instance?.logs.map(l => `[${l.level}] ${l.text}`).join("\n") || "Nothing logged yet. Use console.log() in your plugin."}
                />
            </Modal>
        </ErrorBoundary>
    ));
}

export function CustomPluginCard({ entry }: { entry: CustomPluginEntry; }) {
    const { customPlugins } = useSettings(["customPlugins.plugins.*"]);
    const enabled = !!customPlugins.plugins[entry.fileName]?.enabled;
    const missing = missingApprovals(entry);
    const needsApproval = enabled && (missing.permissions.length > 0 || missing.hosts.length > 0);
    const status = entry.loadError ? "error" : entry.instance?.status ?? "stopped";
    const error = entry.loadError ?? entry.instance?.error;

    return (
        <Card className={cl("custom-card")} defaultPadding>
            <div className={cl("custom-header")}>
                <div>
                    <Heading tag="h4">
                        {entry.meta.name} <span className={cl("custom-version")}>v{entry.meta.version} · {entry.meta.author}</span>
                    </Heading>
                    <Paragraph className={cl("custom-file")}>{entry.fileName}</Paragraph>
                </div>
                <Switch checked={enabled} onChange={v => setCustomPluginEnabled(entry.fileName, v)} />
            </div>

            {entry.meta.description && <Paragraph className={Margins.top8}>{entry.meta.description}</Paragraph>}

            {entry.meta.permissions.length > 0 && (
                <div className={classes(cl("custom-permissions"), Margins.top8)}>
                    {entry.meta.permissions.map(p => (
                        <span key={p} className={classes(cl("custom-chip"), cl(`custom-chip-${PERMISSIONS[p].risk}`))} title={PERMISSIONS[p].label}>{p}</span>
                    ))}
                </div>
            )}

            {needsApproval && <Paragraph className={classes(Margins.top8, cl("custom-error"))}>This plugin now asks for more permissions. Switch it off and on again to review them.</Paragraph>}
            {status === "error" && error && <Paragraph className={classes(Margins.top8, cl("custom-error"))}>{error.slice(0, 600)}</Paragraph>}

            <div className={classes(cl("custom-actions"), Margins.top8)}>
                <span className={cl(`custom-status-${status}`)}>● {status === "running" ? "Running" : status === "error" ? "Error" : "Off"}</span>
                <TextButton variant="link" onClick={() => openDetails(entry)}>Details & settings</TextButton>
                {enabled && <TextButton variant="link" onClick={() => restartCustomPlugin(entry.fileName)}>Restart</TextButton>}
            </div>
        </Card>
    );
}

export function CustomPluginsSection() {
    const { customPlugins } = useSettings(["customPlugins.devMode"]);
    const entries = useCustomPlugins().filter(e => !e.store);

    if (!CUSTOM_PLUGINS_SUPPORTED) return null;

    const count = entries.length;
    const running = entries.filter(e => e.instance?.status === "running").length;

    return (
        <Card className={classes(cl("dev-card"), Margins.bottom16)} defaultPadding>
            <FormSwitch
                title="Plugin Dev Mode"
                description="Load your own plugins from the RustCord plugins folder. They run in a sandbox and only get the permissions you approve."
                value={customPlugins.devMode}
                onChange={setDevMode}
                hideBorder
            />

            {customPlugins.devMode && (
                <div className={cl("dev-body")}>
                    <div className={cl("dev-toolbar")}>
                        <Button size="small" onClick={() => RustCordNative.customPlugins.openFolder()}>Open plugins folder</Button>
                        <Button size="small" variant="secondary" onClick={() => reloadCustomPlugins()}>Reload plugins</Button>
                        <Button size="small" variant="secondary" onClick={() => RustCordNative.native.openExternal(CUSTOM_PLUGIN_DOCS_URL)}>How to make plugins</Button>
                        {count > 0 && <span className={cl("dev-count")}>{count} found · {running} running</span>}
                    </div>

                    {count
                        ? <div className={cl("dev-list")}>{entries.map(entry => <CustomPluginCard key={entry.fileName} entry={entry} />)}</div>
                        : (
                            <div className={cl("dev-empty")}>
                                <Paragraph>No custom plugins yet.</Paragraph>
                                <Paragraph className={cl("custom-file")}>
                                    Put a file named <code>YourPlugin.plugin.js</code> in the plugins folder, then press Reload plugins.
                                </Paragraph>
                            </div>
                        )}
                </div>
            )}
        </Card>
    );
}
