/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { initCustomPlugins } from "@api/CustomPlugins";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

export default definePlugin({
    name: "CustomPlugins",
    description: "Runs sandboxed community plugins, and your own from the plugins folder when Plugin Dev Mode is on",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,
    // Custom plugins add buttons, commands and message hooks through these
    dependencies: ["ChatInputButtonAPI", "CommandsAPI", "ContextMenuAPI", "MessageAccessoriesAPI", "MessageEventsAPI", "MessagePopoverAPI"],

    start: initCustomPlugins
});
