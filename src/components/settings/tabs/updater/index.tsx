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
import { Button } from "@components/Button";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Group, Notice, Section, SettingRow, SwitchRow } from "@components/settings/Layout";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { useAwaiter } from "@utils/react";
import { getRepo, isNewer, UpdateLogger } from "@utils/updater";
import { React } from "@webpack/common";

import gitHash from "~git-hash";

import { CommonProps, HashLink, Newer, Updatable } from "./Components";

function VesktopSection() {
    if (!IS_VESKTOP) return null;

    const [isVesktopOutdated] = useAwaiter<boolean>(VesktopNative.app.isOutdated, { fallbackValue: false });

    return isVesktopOutdated
        ? (
            <Notice
                variant="warning"
                title="Your version of Vesktop is outdated"
                actions={<Button size="small" variant="link" onClick={() => VesktopNative.app.openUpdater()}>Open Vesktop updater</Button>}
            >
                <Paragraph>Vesktop updates separately from RustCord.</Paragraph>
            </Notice>
        )
        : (
            <Notice title="This page updates RustCord, not Vesktop">
                <Paragraph>
                    Vesktop shows its own update popups. You can also install the <Link href="https://vesktop.dev/install">latest version</Link> yourself.
                </Paragraph>
            </Notice>
        );
}

function Updater() {
    const settings = useSettings(["autoUpdate", "autoUpdateNotification"]);

    const [repo, err, repoPending] = useAwaiter(getRepo, {
        fallbackValue: "Loading...",
        onError: e => UpdateLogger.error("Failed to retrieve repo", e)
    });

    const commonProps: CommonProps = {
        repo,
        repoPending
    };

    return (
        <SettingsTab>
            <VesktopSection />

            {isNewer
                ? <Newer {...commonProps} />
                : <Updatable {...commonProps} />
            }

            <Section title="Automatic updates">
                <Group>
                    <SwitchRow
                        title="Update automatically"
                        description="Installs new versions while Discord starts, without asking first"
                        value={settings.autoUpdate}
                        onChange={v => settings.autoUpdate = v}
                    />
                    <SwitchRow
                        title="Tell me when an update is done"
                        description="Shows a notification when RustCord updates itself while Discord is open"
                        value={settings.autoUpdateNotification}
                        onChange={v => settings.autoUpdateNotification = v}
                        disabled={!settings.autoUpdate}
                    />
                </Group>
            </Section>

            <Section title="About this version">
                <Group>
                    <SettingRow title="Version">
                        <code><HashLink hash={gitHash} repo={repo} disabled={repoPending || !!err} /></code>
                    </SettingRow>
                    <SettingRow title="Updates come from">
                        {repoPending
                            ? <Paragraph>{repo}</Paragraph>
                            : err
                                ? <Paragraph>Couldn't find out. Check the console</Paragraph>
                                : <Link href={repo}>{repo.split("/").slice(-2).join("/")}</Link>
                        }
                    </SettingRow>
                </Group>
            </Section>
        </SettingsTab>
    );
}

export default IS_UPDATER_DISABLED
    ? null
    : wrapTab(Updater, "Updater");
