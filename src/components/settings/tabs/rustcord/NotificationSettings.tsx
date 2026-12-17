/*
 * RustCord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openNotificationLogModal } from "@api/Notifications/notificationLog";
import { useSettings } from "@api/Settings";
import { Paragraph } from "@components/Paragraph";
import { ActionRow, Group, Notice, Section, SettingRow } from "@components/settings/Layout";
import { identity } from "@utils/misc";
import { Modal, openModal, Select, Slider } from "@webpack/common";

export function NotificationSection() {
    return (
        <Section title="Notifications" description="Only for notifications sent by RustCord and its plugins, not your Discord messages.">
            <Group>
                <ActionRow
                    title="Notification settings"
                    description="Style, position, how long they stay and how many are kept"
                    onClick={openNotificationSettingsModal}
                />
                <ActionRow title="Notification log" description="See notifications you missed" onClick={openNotificationLogModal} />
            </Group>
        </Section>
    );
}

export function openNotificationSettingsModal() {
    openModal(props => (
        <Modal
            {...props}
            size="lg"
            title="Notification Settings"
            subtitle="Some plugins show you notifications. RustCord notifications appear inside Discord, desktop notifications come from your system, like a ping does."
        >
            <NotificationSettings />
        </Modal>
    ));
}

function NotificationSettings() {
    const settings = useSettings(["notifications.*"]).notifications;

    return (
        <div className="vc-settings-section">
            {settings.useNative !== "never" && Notification?.permission === "denied" && (
                <Notice variant="danger" title="Desktop notifications are blocked">
                    <Paragraph>You denied the notification permission, so desktop notifications won't show up.</Paragraph>
                </Notice>
            )}
            <Group>
                <SettingRow title="Style" stacked>
                    <Select
                        placeholder="Notification Style"
                        options={[
                            { label: "Desktop notifications only when Discord isn't focused", value: "not-focused", default: true },
                            { label: "Always use desktop notifications", value: "always" },
                            { label: "Always use RustCord notifications", value: "never" },
                        ] satisfies Array<{ value: typeof settings["useNative"]; } & Record<string, any>>}
                        closeOnSelect={true}
                        select={v => settings.useNative = v}
                        isSelected={v => v === settings.useNative}
                        serialize={identity}
                    />
                </SettingRow>

                <SettingRow title="Position" description="For RustCord notifications" disabled={settings.useNative === "always"} stacked>
                    <Select
                        isDisabled={settings.useNative === "always"}
                        placeholder="Notification Position"
                        options={[
                            { label: "Bottom right", value: "bottom-right", default: true },
                            { label: "Top right", value: "top-right" },
                        ] satisfies Array<{ value: typeof settings["position"]; } & Record<string, any>>}
                        select={v => settings.position = v}
                        isSelected={v => v === settings.position}
                        serialize={identity}
                    />
                </SettingRow>

                <SettingRow title="How long they stay" description="Set to 0s to keep them until you close them" disabled={settings.useNative === "always"} stacked>
                    <Slider
                        disabled={settings.useNative === "always"}
                        markers={[0, 1000, 2500, 5000, 10_000, 20_000]}
                        minValue={0}
                        maxValue={20_000}
                        initialValue={settings.timeout}
                        onValueChange={v => settings.timeout = v}
                        onValueRender={v => (v / 1000).toFixed(2) + "s"}
                        onMarkerRender={v => (v / 1000) + "s"}
                        stickToMarkers={false}
                    />
                </SettingRow>

                <SettingRow title="Log size" description="How many notifications the log keeps. 0 turns the log off, ∞ keeps everything" stacked>
                    <Slider
                        markers={[0, 25, 50, 75, 100, 200]}
                        minValue={0}
                        maxValue={200}
                        stickToMarkers={true}
                        initialValue={settings.logLimit}
                        onValueChange={v => settings.logLimit = v}
                        onValueRender={v => v === 200 ? "∞" : v}
                        onMarkerRender={v => v === 200 ? "∞" : v}
                    />
                </SettingRow>
            </Group>
        </div>
    );
}
