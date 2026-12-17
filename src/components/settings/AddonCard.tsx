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

import "./AddonCard.css";

import { Paragraph } from "@components/Paragraph";
import { AddonBadge } from "@components/settings/PluginBadge";
import { Switch } from "@components/Switch";
import { Text } from "@components/Text";
import { classNameFactory } from "@utils/css";
import type { MouseEventHandler, ReactNode } from "react";

const cl = classNameFactory("vc-addon-");

interface Props {
    name: ReactNode;
    description: ReactNode;
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
    disabled?: boolean;
    isNew?: boolean;
    onMouseEnter?: MouseEventHandler<HTMLDivElement>;
    onMouseLeave?: MouseEventHandler<HTMLDivElement>;

    infoButton?: ReactNode;
    footer?: ReactNode;
    author?: ReactNode;
}

export function AddonCard({ disabled, isNew, name, infoButton, footer, author, enabled, setEnabled, description, onMouseEnter, onMouseLeave }: Props) {
    return (
        <div className={cl("card")} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
            <div className={cl("header")}>
                <div className={cl("name-author")}>
                    <Text weight="semibold" defaultColor={false} className={cl("name")}>
                        {name}
                        {isNew && <AddonBadge text="NEW" color="#ED4245" />}
                    </Text>

                    {!!author && <Paragraph defaultColor={false} className={cl("author")}>by {author}</Paragraph>}
                </div>

                {infoButton}

                <Switch
                    aria-label={typeof name === "string" ? `Use ${name}` : undefined}
                    checked={enabled}
                    onChange={setEnabled}
                    disabled={disabled}
                />
            </div>

            <Paragraph defaultColor={false} className={cl("note")} title={typeof description === "string" ? description : undefined}>{description}</Paragraph>

            {footer}
        </div>
    );
}
