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

import "./SpecialCard.css";

import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { classNameFactory } from "@utils/css";
import type { PropsWithChildren } from "react";

const cl = classNameFactory("vc-special-");

interface StyledCardProps {
    title: string;
    subtitle?: string;
    description: string;
    cardImage?: string;
    /** Colour of the circle behind the image */
    backgroundColor?: string;
    buttonTitle?: string;
    buttonOnClick?: () => void;
}

export function SpecialCard({ title, subtitle, description, cardImage, backgroundColor = "#9c85ef", buttonTitle, buttonOnClick: onClick, children }: PropsWithChildren<StyledCardProps>) {
    return (
        <Card className={cl("card")}>
            {cardImage && (
                <div className={cl("image-container")} style={{ backgroundColor }}>
                    <img src={cardImage} alt="" className={cl("image")} />
                </div>
            )}
            <div className={cl("text")}>
                <Heading tag="h4">{title}</Heading>
                {subtitle && <Paragraph weight="medium">{subtitle}</Paragraph>}
                <Paragraph>{description}</Paragraph>
            </div>
            {children}
            {buttonTitle && <Button size="small" variant="secondary" onClick={onClick}>{buttonTitle}</Button>}
        </Card>
    );
}
