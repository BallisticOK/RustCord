/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./UIElements.css";

import { ChatBarButtonMap } from "@api/ChatButtons";
import { MessagePopoverButtonMap } from "@api/MessagePopover";
import { SettingsPluginUiElements, useSettings } from "@api/Settings";
import { PlaceholderIcon } from "@components/Icons";
import { Paragraph } from "@components/Paragraph";
import { ActionRow, EmptyState, Group, Section, SwitchRow } from "@components/settings/Layout";
import { RenderModalProps } from "@rustcord/discord-types";
import { classNameFactory } from "@utils/css";
import { IconComponent } from "@utils/types";
import { Modal, openModal } from "@webpack/common";

const cl = classNameFactory("vc-plugin-ui-elements-");

export function UIElementsButton() {
    return (
        <ActionRow
            title="Plugin buttons"
            description="Hide buttons that plugins add to the chat bar and messages"
            onClick={() => openModal(modalProps => <UIElementsModal {...modalProps} />)}
        />
    );
}

function ButtonSection(props: {
    title: string;
    description: string;
    settings: SettingsPluginUiElements;
    buttonMap: Map<string, { icon: IconComponent; }>;
}) {
    const { buttonMap, description, title, settings } = props;

    return (
        <Section title={title} description={description}>
            {buttonMap.size === 0
                ? <EmptyState title="No buttons yet"><Paragraph>Buttons of enabled plugins will appear here.</Paragraph></EmptyState>
                : (
                    <Group>
                        {Array.from(buttonMap, ([name, { icon }]) => {
                            const Icon = icon ?? PlaceholderIcon;
                            return (
                                <SwitchRow
                                    key={name}
                                    title={<><Icon height={20} width={20} />{name}</>}
                                    value={settings[name]?.enabled ?? true}
                                    onChange={v => {
                                        settings[name] ??= {} as any;
                                        settings[name].enabled = v;
                                    }}
                                />
                            );
                        })}
                    </Group>
                )}
        </Section>
    );
}

function UIElementsModal(props: RenderModalProps) {
    const { uiElements } = useSettings(["uiElements.*"]);

    return (
        <Modal {...props} size="md" title="Plugin buttons">
            <div className={cl("modal-content")}>
                <ButtonSection
                    title="Chat bar buttons"
                    description="The buttons on the right side of the chat bar"
                    buttonMap={ChatBarButtonMap}
                    settings={uiElements.chatBarButtons}
                />
                <ButtonSection
                    title="Message buttons"
                    description="The buttons that float on the right when you hover over a message"
                    buttonMap={MessagePopoverButtonMap}
                    settings={uiElements.messagePopoverButtons}
                />
            </div>
        </Modal>
    );
}
