/*
 * RustCord, a modification for Discord's desktop app
 * Copyright (c) 2023 Vendicated and contributors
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

import { useSettings } from "@api/Settings";
import { authorizeCloud, deauthorizeCloud } from "@api/SettingsSync/cloudSetup";
import { deleteCloudSettings, eraseAllCloudData, getCloudSettings, getCloudSyncDirection, putCloudSettings, setCloudSyncDirection } from "@api/SettingsSync/cloudSync";
import { Button } from "@components/Button";
import { CheckedTextInput } from "@components/CheckedTextInput";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Disclosure, Group, Pill, Section, SettingRow, SwitchRow } from "@components/settings/Layout";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { confirmAction } from "@utils/discord";
import { Select, useState } from "@webpack/common";

function validateUrl(url: string) {
    try {
        new URL(url);
        return true;
    } catch {
        return "Invalid URL";
    }
}

function AccountSection() {
    const { cloud } = useSettings(["cloud.authenticated"]);

    return (
        <Section title="Connection">
            <Group>
                <SwitchRow
                    title={<>RustCord Cloud {cloud.authenticated ? <Pill variant="positive">Signed in</Pill> : <Pill>Signed out</Pill>}</>}
                    description="Turning this on asks you to sign in with Discord if you haven't yet"
                    value={cloud.authenticated}
                    onChange={v => {
                        if (v)
                            authorizeCloud();
                        else
                            cloud.authenticated = v;
                    }}
                />
                <SettingRow title="Sign in again" description="Try this if syncing stops working" disabled={!cloud.authenticated}>
                    <Button
                        size="small"
                        variant="secondary"
                        disabled={!cloud.authenticated}
                        onClick={async () => {
                            await deauthorizeCloud();
                            cloud.authenticated = false;
                            await authorizeCloud();
                        }}
                    >
                        Reauthorise
                    </Button>
                </SettingRow>
            </Group>
        </Section>
    );
}

function SettingsSyncSection() {
    const { cloud } = useSettings(["cloud.authenticated", "cloud.settingsSync"]);
    const [syncDirection, setSyncDirection] = useState(getCloudSyncDirection);
    const sectionEnabled = cloud.authenticated && cloud.settingsSync;

    return (
        <Section title="Settings sync" description="Keep your RustCord settings the same on all your devices.">
            <Group>
                <SwitchRow
                    title="Sync my settings"
                    description={cloud.authenticated ? "Saves your RustCord settings to the cloud" : "Sign in to RustCord Cloud first"}
                    value={cloud.settingsSync}
                    onChange={v => { cloud.settingsSync = v; }}
                    disabled={!cloud.authenticated}
                />
                <SettingRow title="On this device" description="Let changes flow both ways, or pick one place to be the source of truth" stacked>
                    <Select
                        options={[
                            {
                                label: "Two-way sync (changes go both directions)",
                                value: "both",
                                default: true,
                            },
                            {
                                label: "This device is the source (upload only)",
                                value: "push",
                            },
                            {
                                label: "The cloud is the source (download only)",
                                value: "pull",
                            },
                            {
                                label: "Don't sync automatically (use the buttons below)",
                                value: "manual",
                            }
                        ]}
                        isSelected={v => v === syncDirection}
                        serialize={v => String(v)}
                        select={v => {
                            setCloudSyncDirection(v);
                            setSyncDirection(v);
                        }}
                        closeOnSelect={true}
                    />
                </SettingRow>
                <SettingRow title="Upload now" description="Replaces the settings in the cloud with this device's" disabled={!sectionEnabled}>
                    <Button size="small" disabled={!sectionEnabled} onClick={() => putCloudSettings(true)}>Upload settings</Button>
                </SettingRow>
                <SettingRow title="Download now" description="Replaces this device's settings with the ones in the cloud. Be careful!" disabled={!sectionEnabled}>
                    <Button size="small" variant="dangerSecondary" disabled={!sectionEnabled} onClick={() => getCloudSettings(true, true)}>Download settings</Button>
                </SettingRow>
            </Group>
        </Section>
    );
}

function BackendSection() {
    const { cloud } = useSettings(["cloud.url"]);

    return (
        <Disclosure title="Use your own server">
            <Paragraph>
                The <Link href="https://github.com/BallisticOK/RustCord/tree/cloud">source code</Link> is AGPL 3.0 licensed, so you can host it yourself.
                Changing the address signs you out.
            </Paragraph>
            <label className="vc-settings-section-text">
                <Paragraph weight="medium">Server address</Paragraph>
                <CheckedTextInput
                    key="backendUrl"
                    initialValue={cloud.url}
                    onChange={async v => {
                        cloud.url = v;
                        cloud.authenticated = false;
                        deauthorizeCloud();
                    }}
                    validate={validateUrl}
                />
            </label>
        </Disclosure>
    );
}

function ResetSection() {
    const { authenticated, settingsSync } = useSettings(["cloud.authenticated", "cloud.settingsSync"]).cloud;

    return (
        <Section title="Delete cloud data">
            <Group>
                <SettingRow title="Synced settings" description="Removes your settings from the cloud. This device keeps its own" disabled={!authenticated || !settingsSync}>
                    <Button size="small" variant="dangerSecondary" disabled={!authenticated || !settingsSync} onClick={() => deleteCloudSettings()}>
                        Delete settings
                    </Button>
                </SettingRow>
                <SettingRow title="Cloud account" description="Erases everything RustCord Cloud has about you. This can't be undone" disabled={!authenticated}>
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        disabled={!authenticated}
                        onClick={() =>
                            confirmAction({
                                title: "Are you sure?",
                                subtitle: "Once your data is erased, we cannot recover it. There's no going back!",
                                confirmText: "Erase it!",
                                cancelText: "Nevermind",
                                onConfirm: eraseAllCloudData,
                            })
                        }
                    >
                        Delete account
                    </Button>
                </SettingRow>
            </Group>
        </Section>
    );
}

function CloudTab() {
    return (
        <SettingsTab
            intro={<>
                RustCord Cloud keeps your settings in sync and stores your backup.
                It <Link href="https://github.com/BallisticOK/RustCord/tree/cloud#privacy">respects your privacy</Link>.
            </>}
        >
            <AccountSection />
            <SettingsSyncSection />
            <ResetSection />
            <BackendSection />
        </SettingsTab>
    );
}

export default wrapTab(CloudTab, "Cloud");
