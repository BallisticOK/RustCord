/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import { managedStyleRootNode } from "@api/Styles";
import { Devs } from "@utils/constants";
import { createAndAppendStyle } from "@utils/css";
import definePlugin, { OptionType } from "@utils/types";

let style: HTMLStyleElement;

const settings = definePluginSettings({
    collapseEmbeds: {
        type: OptionType.BOOLEAN,
        description: "Collapse embeds by default",
        default: true,
        onChange: setCss
    },
    collapseImages: {
        type: OptionType.BOOLEAN,
        description: "Collapse images and videos by default",
        default: true,
        onChange: setCss
    },
    maxCollapsedHeight: {
        type: OptionType.NUMBER,
        description: "Max height (px) before collapsing",
        default: 0,
        min: 0,
        onChange: setCss
    }
});

function setCss() {
    const selectors: string[] = [];
    if (settings.store.collapseEmbeds) selectors.push("[class*='embedWrapper']");
    if (settings.store.collapseImages) selectors.push("[class*='imageContainer']", "[class*='videoContainer']");

    if (selectors.length === 0) {
        style.textContent = "";
        return;
    }

    const maxH = settings.store.maxCollapsedHeight;
    style.textContent = selectors.map(s =>
        `[class*="messageListItem"] ${s} { max-height: ${maxH || 32}px; overflow: hidden; cursor: pointer; opacity: 0.6; transition: all 0.2s; border-radius: 4px; }` +
        `[class*="messageListItem"] ${s}:hover, [class*="messageListItem"] ${s}.rc-compact-media-expanded { max-height: none; overflow: visible; opacity: 1; }`
    ).join("\n");
}

export default definePlugin({
    name: "CompactMedia",
    authors: [Devs.BallisticOK],
    description: "Collapses large embeds and images by default, expand on click to save vertical space",
    tags: ["Media", "Appearance", "Chat"],
    settings,

    start() {
        style = createAndAppendStyle("CompactMedia", managedStyleRootNode);
        setCss();
        document.addEventListener("click", onClick);
    },

    stop() {
        style.remove();
        document.removeEventListener("click", onClick);
    }
});

function onClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const wrapper = target.closest("[class*='embedWrapper'], [class*='imageContainer'], [class*='videoContainer']") as HTMLElement | null;
    if (wrapper) wrapper.classList.toggle("rc-compact-media-expanded");
}
