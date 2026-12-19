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

import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Notice, SettingsTabs } from "@components/settings/Layout";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { getStylusWebStoreUrl } from "@utils/web";
import { React, useState } from "@webpack/common";

import { CommunityThemesTab } from "./CommunityThemesTab";
import { CspErrorCard } from "./CspErrorCard";
import { LocalThemesTab } from "./LocalThemesTab";
import { OfficialThemesTab } from "./OfficialThemesTab";

const enum ThemeTab {
    LOCAL,
    OFFICIAL,
    COMMUNITY
}

function ThemesTab() {
    const [currentTab, setCurrentTab] = useState(ThemeTab.LOCAL);

    return (
        <SettingsTab>
            <SettingsTabs<ThemeTab>
                tabs={[
                    { id: ThemeTab.LOCAL, label: "Local Themes" },
                    { id: ThemeTab.OFFICIAL, label: "Official" },
                    { id: ThemeTab.COMMUNITY, label: "Community" }
                ]}
                selected={currentTab}
                onSelect={setCurrentTab}
            />

            <CspErrorCard />

            {currentTab === ThemeTab.LOCAL && <LocalThemesTab />}
            {currentTab === ThemeTab.OFFICIAL && <OfficialThemesTab />}
            {currentTab === ThemeTab.COMMUNITY && <CommunityThemesTab />}

            <Paragraph defaultColor={false} className="vc-settings-muted">
                Discord feels slow? Try turning your themes and QuickCSS off. The most common cause of lag is the <code>:has()</code> selector.
            </Paragraph>
        </SettingsTab>
    );
}

function UserscriptThemesTab() {
    return (
        <SettingsTab>
            <Notice variant="danger" title="Themes are not supported on the Userscript!">
                <Paragraph>
                    You can instead install themes with the <Link href={getStylusWebStoreUrl()}>Stylus extension</Link>!
                </Paragraph>
            </Notice>
        </SettingsTab>
    );
}

export default IS_USERSCRIPT
    ? wrapTab(UserscriptThemesTab, "Themes")
    : wrapTab(ThemesTab, "Themes");
