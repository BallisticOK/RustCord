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

import ErrorBoundary from "@components/ErrorBoundary";
import { handleComponentFailed } from "@components/handleComponentFailed";
import { Paragraph } from "@components/Paragraph";
import { RUSTCORD_STICKER } from "@utils/logo";
import { onlyOnce } from "@utils/onlyOnce";
import { Modal, openModal } from "@webpack/common";
import type { ComponentType, PropsWithChildren, ReactNode } from "react";

export function SettingsTab({ intro, children }: PropsWithChildren<{ intro?: ReactNode; }>) {
    return (
        <section className="vc-settings-tab">
            <div className="vc-settings-header">
                <img className="vc-settings-header-mascot" src={RUSTCORD_STICKER} alt="" draggable={false} />
                <div className="vc-settings-header-text">
                    <span className="vc-settings-header-title">RustCord</span>
                    <span className="vc-settings-header-sub">your cozy Discord, your way ✨</span>
                </div>
            </div>
            {intro && <Paragraph size="md" defaultColor={false} className="vc-settings-intro">{intro}</Paragraph>}
            {children}
        </section>
    );
}

export const handleSettingsTabError = onlyOnce(handleComponentFailed);

export function wrapTab(component: ComponentType<any>, tab: string) {
    const wrapped = ErrorBoundary.wrap(component, {
        displayName: `${tab}SettingsTab`,
        message: `Failed to render the ${tab} tab. If this issue persists, try using the installer to reinstall!`,
        onError: handleSettingsTabError,
    });

    return wrapped;
}

export function openSettingsTabModal(Tab: ComponentType<any>) {
    Tab = wrapTab(Tab, Tab.displayName || "SettingsTab");

    try {
        openModal(props => (
            <Modal
                {...props}
                size="lg"
                title={Tab.displayName?.replace("SettingsTab", "") || "Settings"}
            >
                <Tab />
            </Modal>
        ));
    } catch {
        handleSettingsTabError();
    }
}
