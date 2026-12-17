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

import { openNotificationLogModal } from "@api/Notifications/notificationLog";
import { useSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { FolderIcon, GithubIcon, LogIcon, PaintbrushIcon, RestartIcon } from "@components/Icons";
import { ActionRow, Group, Section, SwitchRow } from "@components/settings/Layout";
import { QuickAction, QuickActionCard } from "@components/settings/QuickAction";
import { SpecialCard } from "@components/settings/SpecialCard";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { openContributorModal } from "@components/settings/tabs/plugins/ContributorModal";
import { openPluginModal } from "@components/settings/tabs/plugins/PluginModal";
import NoTrack from "@plugins/_core/noTrack";
import SettingsPlugin from "@plugins/_core/settings";
import { gitRemote } from "@shared/rustcordUserAgent";
import { IS_WINDOWS } from "@utils/constants";
import { isPluginDev } from "@utils/misc";
import { relaunch } from "@utils/native";
import { promptToRestart } from "@utils/promptToRestart";
import { React, useMemo, UserStore } from "@webpack/common";

import { DonateButtonComponent, isDonor } from "./DonateButton";
import { MacOSVibrancySettings } from "./MacVibrancySettings";
import { NotificationSection } from "./NotificationSettings";
import { openPlayground } from "./playground";
import { WindowsMaterialSettings } from "./WindowsMaterialSettings";

const DEFAULT_DONATE_IMAGE = "https://cdn.discordapp.com/emojis/1026533090627174460.png";
const SHIGGY_DONATE_IMAGE = "https://media.discordapp.net/stickers/1039992459209490513.png";
const VENNIE_DONATOR_IMAGE = "https://cdn.discordapp.com/emojis/1238120638020063377.png";
const COZY_CONTRIB_IMAGE = "https://cdn.discordapp.com/emojis/1026533070955872337.png";

type BooleanSetting = "useQuickCss" | "rustcordBadge" | "shareStats" | "disableBackgroundOptimization" | "enableReactDevtools" | "nativeTitleBar" | "rustCordIcon" | "transparent" | "winCtrlQ" | "disableMinSize";

function SettingSwitch({ setting, title, description, needsRestart }: {
    setting: BooleanSetting;
    title: string;
    description?: string;
    needsRestart?: boolean;
}) {
    const settings = useSettings([setting]);

    return (
        <SwitchRow
            title={title}
            description={description}
            needsRestart={needsRestart}
            value={settings[setting]}
            onChange={v => {
                settings[setting] = v;
                if (needsRestart) promptToRestart("relaunch");
            }}
        />
    );
}

function BlockAnalyticsSwitch() {
    const { disableAnalytics } = NoTrack.settings.use(["disableAnalytics"]);
    const { description, restartNeeded } = NoTrack.settings.def.disableAnalytics;

    return (
        <SwitchRow
            title="Block Discord analytics"
            description={description}
            needsRestart={restartNeeded}
            value={disableAnalytics}
            onChange={v => {
                NoTrack.settings.store.disableAnalytics = v;
                if (restartNeeded) promptToRestart("relaunch");
            }}
        />
    );
}

function SupportCards() {
    const donateImage = useMemo(() =>
        Math.random() > 0.5 ? DEFAULT_DONATE_IMAGE : SHIGGY_DONATE_IMAGE,
        []
    );
    const user = UserStore?.getCurrentUser();

    return (
        <>
            {isPluginDev(user?.id) && (
                <SpecialCard
                    title="Thank you for contributing!"
                    description="Since you've contributed to RustCord you now have a cool new badge!"
                    cardImage={COZY_CONTRIB_IMAGE}
                    backgroundColor="#EDCC87"
                >
                    <Button size="small" variant="secondary" onClick={() => openContributorModal(user)}>See what you've contributed to</Button>
                </SpecialCard>
            )}

            {isDonor(user?.id)
                ? (
                    <SpecialCard
                        title="Thank you for donating!"
                        description="You can manage your perks at any time by messaging @vending.machine."
                        cardImage={VENNIE_DONATOR_IMAGE}
                        backgroundColor="#ED87A9"
                    >
                        <DonateButtonComponent />
                    </SpecialCard>
                )
                : (
                    <SpecialCard
                        title="Support Vencord"
                        description="RustCord is built on Vencord. Donations go to Vencord's developer."
                        cardImage={donateImage}
                        backgroundColor="#c3a3ce"
                    >
                        <DonateButtonComponent />
                    </SpecialCard>
                )}
        </>
    );
}

function RustCordSettings() {
    return (
        <SettingsTab>
            <QuickActionCard>
                <QuickAction Icon={LogIcon} text="Notification log" action={openNotificationLogModal} />
                <QuickAction Icon={PaintbrushIcon} text="Edit QuickCSS" action={() => RustCordNative.quickCss.openEditor()} />
                {!IS_WEB && (
                    <>
                        <QuickAction Icon={RestartIcon} text="Relaunch Discord" action={relaunch} />
                        <QuickAction Icon={FolderIcon} text="Open settings folder" action={() => RustCordNative.settings.openFolder()} />
                    </>
                )}
                <QuickAction
                    Icon={GithubIcon}
                    text="View source code"
                    action={() => RustCordNative.native.openExternal("https://github.com/" + gitRemote)}
                />
                {IS_DEV && <QuickAction Icon={PaintbrushIcon} text="Component playground" action={() => openPlayground()} />}
            </QuickActionCard>

            <Section title="Appearance" description="How Discord and its window look. Themes have their own page.">
                <Group>
                    <SettingSwitch setting="useQuickCss" title="Use QuickCSS" description="Apply the CSS you wrote in the QuickCSS editor" />
                    {!IS_WEB && (
                        <SettingSwitch
                            setting="transparent"
                            title="Transparent window"
                            description="Only does something with a theme that supports transparency. The window can't be resized while this is on"
                            needsRestart
                        />
                    )}
                    <WindowsMaterialSettings />
                    <MacOSVibrancySettings />
                    {IS_DISCORD_DESKTOP && IS_WINDOWS && (
                        <SettingSwitch setting="rustCordIcon" title="RustCord icon" description="Use RustCord's icon for Discord in the taskbar, the tray and your shortcuts" needsRestart />
                    )}
                    {IS_DISCORD_DESKTOP && (
                        <SettingSwitch setting="nativeTitleBar" title="System title bar" description="Show your system's title bar as well as Discord's own" needsRestart />
                    )}
                    {IS_DISCORD_DESKTOP && (
                        <SettingSwitch setting="disableMinSize" title="No minimum window size" description="Make the window as small as you like" needsRestart />
                    )}
                    <ActionRow
                        title="Move the RustCord section"
                        description="Choose where these pages sit in Discord's settings list"
                        onClick={() => openPluginModal(SettingsPlugin)}
                    />
                </Group>
            </Section>

            <Section title="Privacy and sharing">
                <Group>
                    <BlockAnalyticsSwitch />
                    <SettingSwitch
                        setting="rustcordBadge"
                        title="Show the RustCord badge on my profile"
                        description="Other RustCord users see it, plus a Switched from Vencord badge if you came from Vencord. Needs you to be signed in to RustCord Cloud. Turn it off to take your name off the list"
                    />
                    <SettingSwitch
                        setting="shareStats"
                        title="Share anonymous usage stats"
                        description="Once a day, sends a random id (not your Discord account), your RustCord version and which plugins you have on, for the public stats on rustcord.site. Turning it off deletes what was sent"
                    />
                </Group>
            </Section>

            <NotificationSection />

            {!IS_WEB && (
                <Section title="App behaviour">
                    <Group>
                        {IS_DISCORD_DESKTOP && (
                            <SettingSwitch
                                setting="disableBackgroundOptimization"
                                title="Keep running in the background"
                                description="Turns off background optimisation, so Discord keeps updating when it isn't focused. Helps if it unloads or disconnects"
                                needsRestart
                            />
                        )}
                        {IS_WINDOWS && (
                            <SettingSwitch setting="winCtrlQ" title="Close Discord with Ctrl+Q" description="Works alongside Alt+F4" needsRestart />
                        )}
                        <SettingSwitch
                            setting="enableReactDevtools"
                            title="React Developer Tools"
                            description="For plugin developers. Leave this off if you don't know what it is"
                            needsRestart
                        />
                    </Group>
                </Section>
            )}

            <Section title="Support">
                <SupportCards />
            </Section>
        </SettingsTab>
    );
}

export default wrapTab(RustCordSettings, "RustCord Settings");
