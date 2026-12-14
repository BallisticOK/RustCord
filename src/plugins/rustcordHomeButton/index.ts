/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import { setDynamicStyle } from "@utils/css";
import { RUSTCORD_STICKER } from "@utils/logo";
import definePlugin from "@utils/types";

const STYLE_ID = "rustcord-home-button";

// The home (Direct Messages) button at the top of the server list. Its data attribute
// is stable across Discord updates, unlike its hashed class names.
const HOME = '[data-list-item-id="guildsnav___home"]';

const css = `
${HOME} svg { opacity: 0 !important; }
${HOME} [class*="childWrapper"] {
    background-image: url("${RUSTCORD_STICKER}");
    background-repeat: no-repeat;
    background-position: center;
    background-size: 82%;
    transition: background-size .15s ease, background-color .15s ease;
}
${HOME}:hover [class*="childWrapper"] { background-size: 90%; }
`;

export default definePlugin({
    name: "RustCordHomeButton",
    description: "Shows the RustCord mascot in place of the Discord logo on the home button",
    authors: [Devs.BallisticOK],
    enabledByDefault: true,

    start() {
        setDynamicStyle(STYLE_ID, css);
    },

    stop() {
        setDynamicStyle(STYLE_ID, null);
    }
});
