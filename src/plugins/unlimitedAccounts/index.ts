/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

export default definePlugin({
    name: "UnlimitedAccounts",
    description: "Removes the five account limit from Discord's account switcher",
    tags: ["Utility", "Customisation"],
    authors: [Devs.BallisticOK],
    enabledByDefault: true,

    patches: [
        // Discord signs out every account past the fifth when it connects
        {
            find: 'displayName="MultiAccountStore"',
            replacement: {
                match: /\.length>5&&(?=\i\.splice\(5\))/,
                replace: ".length>1/0&&"
            }
        },
        // "Add an account" refuses at the same limit
        {
            find: "maxNumAccounts:5",
            replacement: {
                match: /\i\.length>=5\?\i\(!0\):/,
                replace: ""
            }
        }
    ]
});
