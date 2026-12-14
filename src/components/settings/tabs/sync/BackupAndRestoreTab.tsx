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
import { Card } from "@components/Card";
import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { Text } from "@components/Text";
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

    useEffect(() => {
        if (cloud.authenticated) getCloudBlobDate("backup").then(setLastBackup).catch(() => { });
    }, [cloud.authenticated]);

    return (
        <>
            <Heading tag="h4" className={Margins.top16}>Back up to RustCord Cloud</Heading>
            {cloud.authenticated
                ? (
                    <>
                        <Paragraph size="md">
                            Keeps one full backup in RustCord Cloud: settings, Quick CSS, themes and plugin data.
                            {lastBackup ? ` Last backup: ${new Date(lastBackup).toLocaleString()}.` : " You haven't made one yet."}
                        </Paragraph>
                        <Flex>
                            <Button onClick={() => backupToCloud(setLastBackup)}>Back up everything now</Button>
                            <Button variant="secondary" disabled={!lastBackup} onClick={restoreFromCloud}>Restore from Cloud</Button>
                        </Flex>
                    </>
                )
                : <Paragraph size="md">Sign in on the Cloud tab to keep a backup in RustCord Cloud.</Paragraph>}
        </>
    );
}

function BackupAndRestoreTab() {
    return (
        <SettingsTab>
            <Flex flexDirection="column" gap="0.5em">
                <Card variant="warning">
                    <Heading tag="h4">Warning</Heading>
                    <Paragraph>Importing a backup will overwrite your current settings.</Paragraph>
                </Card>

                <Paragraph size="md" className={Margins.bottom8}>
                    Save your RustCord setup to a file to move it to another device, or to recover it after reinstalling
                    RustCord or Discord. Login secrets (your Cloud sign-in and DiscordMCP token) are never included.
                </Paragraph>

                <Heading tag="h4">A settings export contains:</Heading>
                <Text size="md" className={Margins.bottom8}>
                    <ul>
                        <li>&mdash; Custom QuickCSS</li>
                        <li>&mdash; Theme Links</li>
                        <li>&mdash; Plugin Settings</li>
                    </ul>
                </Text>
                <Heading tag="h4">"Export everything" also contains:</Heading>
                <Text size="md" className={Margins.bottom8}>
                    <ul>
                        <li>&mdash; Your theme files</li>
                        <li>&mdash; Plugin data, like bookmarks, reminders, scheduled messages and renamed users</li>
                    </ul>
                </Text>

                <Flex>
                    <Button onClick={() => uploadSettingsBackup()}>
                        Import Backup
                    </Button>
                    <Button variant="secondary" onClick={() => downloadSettingsBackup()}>
                        Export Settings
                    </Button>
                    <Button variant="secondary" onClick={() => downloadSettingsBackup({ full: true })}>
                        Export Everything
                    </Button>
                </Flex>

                <CloudBackupSection />
            </Flex>
        </SettingsTab >
    );
}

export default wrapTab(BackupAndRestoreTab, "Backup & Restore");
