/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Devs } from "@utils/constants";
import { setDynamicStyle } from "@utils/css";
import definePlugin, { OptionType } from "@utils/types";

const STYLE_ID = "vc-accessibility-tweaks";
const FILTER_ID = "vc-accessibility-filters";

// Daltonization matrices: the colour information each deficiency loses is shifted onto channels that can still be told apart
const MATRICES = {
    protanopia: "1 0 0 0 0  -0.255 1.255 0 0 0  0.303 -0.545 1.242 0 0  0 0 0 1 0",
    deuteranopia: "0.885 0.115 0 0 0  0 1 0 0 0  -0.49 0.19 1.3 0 0  0 0 0 1 0",
    tritanopia: "1.05 -0.382 0.332 0 0  0 1.234 -0.234 0 0  0 0 1 0 0  0 0 0 1 0"
} as const;

const update = () => {
    const s = settings.store;
    const rules: string[] = [];

    if (s.fontFamily.trim()) {
        rules.push(`:root { --font-primary: ${s.fontFamily}, sans-serif !important; --font-display: ${s.fontFamily}, sans-serif !important; }`);
    }
    if (s.letterSpacing) {
        rules.push(`[class*="messageContent"], [class*="markup"] { letter-spacing: ${s.letterSpacing / 100}em !important; word-spacing: ${s.letterSpacing / 50}em !important; }`);
    }
    if (s.lineHeight !== 100) {
        rules.push(`[class*="messageContent"], [class*="markup"] { line-height: ${1.375 * s.lineHeight / 100} !important; }`);
    }
    if (s.underlineLinks) {
        rules.push('[class*="messageContent"] a, [class*="markup"] a { text-decoration: underline !important; }');
    }
    const filters = [
        s.colorFilter !== "none" && `url(#${FILTER_ID}-${s.colorFilter})`,
        s.contrast !== 100 && `contrast(${s.contrast}%)`
    ].filter(Boolean);
    if (filters.length) rules.push(`html { filter: ${filters.join(" ")}; }`);

    setDynamicStyle(STYLE_ID, rules.join("\n") || null);
};

const settings = definePluginSettings({
    fontFamily: {
        type: OptionType.STRING,
        description: "Font to use everywhere, e.g. \"OpenDyslexic\" or \"Atkinson Hyperlegible\". The font must be installed on your computer",
        default: "",
        onChange: update
    },
    letterSpacing: {
        type: OptionType.SLIDER,
        description: "Extra space between letters in messages",
        markers: [0, 2, 4, 6, 8, 10, 12],
        default: 0,
        stickToMarkers: true,
        onChange: update
    },
    lineHeight: {
        type: OptionType.SLIDER,
        description: "Line height of messages, in percent of the default",
        markers: [100, 125, 150, 175, 200],
        default: 100,
        stickToMarkers: true,
        onChange: update
    },
    underlineLinks: {
        type: OptionType.BOOLEAN,
        description: "Underline links in messages so they don't rely on colour alone",
        default: false,
        onChange: update
    },
    colorFilter: {
        type: OptionType.SELECT,
        description: "Colour correction filter for colour vision deficiency (experimental)",
        options: [
            { label: "None", value: "none", default: true },
            { label: "Protanopia (red-weak)", value: "protanopia" },
            { label: "Deuteranopia (green-weak)", value: "deuteranopia" },
            { label: "Tritanopia (blue-weak)", value: "tritanopia" }
        ],
        onChange: update
    },
    contrast: {
        type: OptionType.SLIDER,
        description: "Contrast, in percent",
        markers: [100, 110, 120, 130, 140, 150],
        default: 100,
        stickToMarkers: true,
        onChange: update
    }
});

let svg: SVGSVGElement | undefined;

function addFilters() {
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("style", "position:absolute;width:0;height:0");
    for (const [name, values] of Object.entries(MATRICES)) {
        const filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
        filter.id = `${FILTER_ID}-${name}`;
        const matrix = document.createElementNS("http://www.w3.org/2000/svg", "feColorMatrix");
        matrix.setAttribute("type", "matrix");
        matrix.setAttribute("values", values);
        filter.append(matrix);
        svg.append(filter);
    }
    document.body.append(svg);
}

export default definePlugin({
    name: "AccessibilityTweaks",
    description: "Dyslexia-friendly fonts, letter and line spacing, underlined links, colour vision filters and contrast",
    tags: ["Accessibility", "Appearance"],
    authors: [Devs.BallisticOK],
    settings,

    start() {
        addFilters();
        update();
    },

    stop() {
        svg?.remove();
        setDynamicStyle(STYLE_ID, null);
    }
});
