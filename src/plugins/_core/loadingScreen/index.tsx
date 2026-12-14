/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import { RUSTCORD_STICKER_LARGE } from "@utils/logo";
import definePlugin from "@utils/types";
import { useEffect } from "@webpack/common";

import style from "./style.css?managed";

interface LogoProps {
    className?: string;
    onReady?(): void;
}

// Stands in for Discord's spinning logo video. Discord waits for the video's onReady before it
// fades the loading screen content in, so call it straight away.
function LoadingLogo({ className, onReady }: LogoProps) {
    useEffect(() => { onReady?.(); }, []);

    return (
        <div className={`rc-loading-logo ${className ?? ""}`}>
            <img src={RUSTCORD_STICKER_LARGE} alt="RustCord" draggable={false} />
        </div>
    );
}

export default definePlugin({
    name: "RustCordLoadingScreen",
    description: "Puts the RustCord logo on Discord's loading screen and on the updater window that opens first",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,
    managedStyle: style,

    patches: [
        {
            find: "#{intl::LOADING_DID_YOU_KNOW}",
            replacement: [
                {
                    // The logo video: (0,jsx)(Video,{autoPlay:!0,loop:...,onReady:...})
                    match: /(?<=\(0,\i\.jsxs?\)\()\i\.\i(?=,\{autoPlay:!0,loop:)/,
                    replace: "$self.LoadingLogo"
                },
                {
                    // Tag the loading screen so the stylesheet can tint it
                    match: /(?<=className:)(\i\.\i)(?=,"data-fade":)/,
                    replace: '$1+" rc-loading-screen"'
                }
            ]
        }
    ],

    LoadingLogo
});
