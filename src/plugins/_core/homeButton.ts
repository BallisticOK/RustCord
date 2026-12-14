/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import { setDynamicStyle } from "@utils/css";
import { Logger } from "@utils/Logger";
import { RUSTCORD_STICKER } from "@utils/logo";
import definePlugin from "@utils/types";

const STYLE_ID = "rustcord-home-button";
const MARK = "rc-home-button";
const logger = new Logger("RustCordHomeButton");

// Discord's markup for this button differs between the web and desktop apps and changes over time,
// so instead of one fixed selector the button is found with a few fallbacks and tagged with a class.
const FINDERS: Array<[string, () => Element | null]> = [
    ["list item id", () => document.querySelector('[data-list-item-id$="___home"]')],
    ["direct messages label", () => document.querySelector('[role="treeitem"][aria-label*="Direct Messages" i], [aria-label*="Direct Messages" i][role="listitem"]')],
    ["first server list item", () => document.querySelector('[class*="guilds_"] [role="tree"] [role="treeitem"]')],
];

const css = `
/* The web app draws Discord's logo as an <svg>, the desktop app as an animated <canvas> */
.${MARK} [class*="childWrapper"] > *, .${MARK}[class*="childWrapper"] > * { opacity: 0 !important; }
.${MARK} [class*="childWrapper"], .${MARK}[class*="childWrapper"] {
    background-image: url("${RUSTCORD_STICKER}") !important;
    background-repeat: no-repeat !important;
    background-position: center !important;
    background-size: 82% !important;
    transition: background-size .15s ease;
}
.${MARK}:hover [class*="childWrapper"] { background-size: 90% !important; }
`;

let observer: MutationObserver | undefined;
let lastStrategy: string | undefined;
let queued = false;

// Short outline of the button's markup for the log, so changes on Discord's side are easy to spot
function describe(el: Element, depth = 0): string {
    const cls = typeof el.className === "string" ? el.className.split(" ")[0]?.split("_")[0] : "";
    const self = el.tagName.toLowerCase() + (cls ? `.${cls}` : "");
    if (depth >= 3 || !el.children.length) return self;
    return `${self}(${Array.from(el.children, c => describe(c, depth + 1)).join(" ")})`;
}

function tag() {
    queued = false;
    for (const [strategy, find] of FINDERS) {
        const el = find();
        if (!el) continue;
        if (!el.classList.contains(MARK)) {
            document.querySelectorAll(`.${MARK}`).forEach(old => old !== el && old.classList.remove(MARK));
            el.classList.add(MARK);
        }
        if (strategy !== lastStrategy) {
            lastStrategy = strategy;
            logger.info(`Found the home button by ${strategy}: ${describe(el)}`);
        }
        return;
    }
}

export default definePlugin({
    name: "RustCordHomeButton",
    description: "Shows the RustCord mascot in place of the Discord logo on the home button",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,

    start() {
        setDynamicStyle(STYLE_ID, css);
        tag();

        // The server list re-renders often; re-tag the button whenever it's replaced
        observer = new MutationObserver(() => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(tag);
        });
        observer.observe(document.body, { childList: true, subtree: true });

        setTimeout(() => {
            if (!document.querySelector(`.${MARK}`)) logger.warn("Couldn't find the home button. Discord may have changed it.");
        }, 20_000);
    },

    stop() {
        observer?.disconnect();
        observer = undefined;
        document.querySelectorAll(`.${MARK}`).forEach(el => el.classList.remove(MARK));
        setDynamicStyle(STYLE_ID, null);
    }
});
