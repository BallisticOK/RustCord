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

import { useSettings } from "@api/Settings";
import { getCloudBlob, getCloudBlobDate, putCloudBlob } from "@api/SettingsSync/cloudBlobs";
import { downloadSettingsBackup, exportSettings, importSettings, uploadSettingsBackup } from "@api/SettingsSync/offline";
import { Button } from "@components/Button";
import { Paragraph } from "@components/Paragraph";
import { Group, Notice, Section, SettingRow } from "@components/settings/Layout";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { Alerts, showToast, useEffect, useState } from "@webpack/common";

async function backupToCloud(onDone: (at: number) => void) {
    try {
        const backup = JSON.parse(await exportSettings({ full: true, minify: true }));
        onDone(await putCloudBlob("backup", backup));
        showToast({ text: "Everything is backed up to RustCord Cloud", variant: "success" });
    } catch (e) {
        showToast({ text: `Backup failed: ${(e as Error).message}`, variant: "critical" });
    }
}

function restoreFromCloud() {
    Alerts.show({
        title: "Restore from RustCord Cloud?",
        body: "This replaces your settings, Quick CSS, themes and plugin data on this device with the Cloud backup. Restart Discord afterwards.",
        confirmText: "Restore",
        cancelText: "Cancel",
        async onConfirm() {
            try {
                const res = await getCloudBlob<unknown>("backup");
                if (!res) return showToast({ text: "There's no backup in RustCord Cloud yet", variant: "critical" });
                await importSettings(JSON.stringify(res.value));
                showToast({ text: "Restored. Restart Discord to finish", variant: "success" });
            } catch (e) {
                showToast({ text: `Restore failed: ${(e as Error).message}`, variant: "critical" });
            }
        }
    });
}

function CloudBackupSection() {
    const { cloud } = useSettings(["cloud.authenticated"]);
    const [lastBackup, setLastBackup] = useState<number | null>(null);
    const [isBusy, setIsBusy] = useState(false);

    useEffect(() => {
        if (cloud.authenticated) getCloudBlobDate("backup").then(setLastBackup).catch(() => { });
    }, [cloud.authenticated]);

    async function backUp() {
        setIsBusy(true);
        await backupToCloud(setLastBackup);
        setIsBusy(false);
    }

    return (
        <Section title="In RustCord Cloud" description="Keeps one full backup: settings, QuickCSS, themes and plugin data.">
            {cloud.authenticated
                ? (
                    <Group>
                        <SettingRow
                            title="Back up everything"
                            description={lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString()}` : "You haven't made a backup yet"}
                        >
                            <Button size="small" disabled={isBusy} onClick={backUp}>{isBusy ? "Backing up..." : "Back up now"}</Button>
                        </SettingRow>
                        <SettingRow title="Restore this device" description="Replaces what's on this device with the Cloud backup">
                            <Button size="small" variant="secondary" disabled={!lastBackup || isBusy} onClick={restoreFromCloud}>Restore</Button>
                        </SettingRow>
                    </Group>
                )
                : (
                    <Notice title="You're not signed in">
                        <Paragraph>Sign in on the Cloud page to keep a backup in RustCord Cloud.</Paragraph>
                    </Notice>
                )}
        </Section>
    );
}

function BackupAndRestoreTab() {
    return (
        <SettingsTab intro="Move your setup to another device, or get it back after reinstalling RustCord or Discord. Login secrets, like your Cloud sign-in, are never included.">
            <Section title="Save to a file">
                <Group>
                    <SettingRow title="Settings" description="QuickCSS, theme links and plugin settings">
                        <Button size="small" onClick={() => downloadSettingsBackup()}>Export settings</Button>
                    </SettingRow>
                    <SettingRow
                        title="Everything"
                        description="Settings, plus your theme files and plugin data like bookmarks, reminders, scheduled messages and renamed users"
                    >
                        <Button size="small" onClick={() => downloadSettingsBackup({ full: true })}>Export everything</Button>
                    </SettingRow>
                </Group>
            </Section>

            <Section title="Restore from a file">
                <Notice
                    variant="warning"
                    title="This overwrites your current settings"
                    actions={<Button size="small" variant="secondary" onClick={() => uploadSettingsBackup()}>Choose a backup</Button>}
                >
                    <Paragraph>Export your settings first if you might want them back.</Paragraph>
                </Notice>
            </Section>

            <CloudBackupSection />
        </SettingsTab>
    );
}

export default wrapTab(BackupAndRestoreTab, "Backup & Restore");
