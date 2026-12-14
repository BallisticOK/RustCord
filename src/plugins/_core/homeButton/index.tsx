/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import { RUSTCORD_STICKER } from "@utils/logo";
import definePlugin from "@utils/types";

import style from "./style.css?managed";

// Rendered by Discord itself in place of its home icon (Clyde, or the custom app icon on desktop),
// so it survives re-renders without anything watching the DOM.
function HomeIcon() {
    return <img className="rc-home-icon" src={RUSTCORD_STICKER} alt="" draggable={false} />;
}

export default definePlugin({
    name: "RustCordHomeButton",
    description: "Shows the RustCord sticker in place of the Discord logo on the home button",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,
    managedStyle: style,

    patches: [
        {
            find: ".canKeepDesktopIconWithoutPremium(",
            replacement: {
                // return customIcon != null && useCustom ? <AppIcon id={...} size={SIZE_48} /> : <ClydeIcon />
                match: /return null!=\i&&\i\?\(0,\i\.jsxs?\)\(\i\.\i,\{id:\i\.id,size:\i\.\i\.SIZE_48\}\):\i(?=\})/,
                replace: "return $self.HomeIcon()"
            }
        }
    ],

    HomeIcon
});
