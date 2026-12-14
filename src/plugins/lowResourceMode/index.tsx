/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Paragraph } from "@components/Paragraph";
import { Devs } from "@utils/constants";
import { setDynamicStyle } from "@utils/css";
import definePlugin, { OptionType } from "@utils/types";
import { useEffect, useState } from "@webpack/common";

const STYLE_ID = "vc-low-resource-mode";

const RULES = {
    disableAnimations: "*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition: none !important; }",
    disableBlur: "* { backdrop-filter: none !important; }",
    hideAvatarDecorations: '[class*="avatarDecoration"] { display: none !important; }',
    hideProfileEffects: '[class*="profileEffects"] { display: none !important; }',
    hideNameplates: '[class*="nameplate"] { display: none !important; }'
} as const;

const update = () => {
    const css = Object.entries(RULES)
        .filter(([key]) => settings.store[key as keyof typeof RULES])
        .map(([, rule]) => rule)
        .join("\n");
    setDynamicStyle(STYLE_ID, css || null);
};

function formatMb(bytes: number) {
    return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}

function ResourceReadout() {
    const [memory, setMemory] = useState((performance as any).memory);

    useEffect(() => {
        const id = setInterval(() => setMemory({ ...(performance as any).memory }), 2000);
        return () => clearInterval(id);
    }, []);

    if (!memory) return <Paragraph>Memory usage isn't available in this browser.</Paragraph>;

    return (
        <Paragraph>
            JavaScript memory: {formatMb(memory.usedJSHeapSize)} used of {formatMb(memory.totalJSHeapSize)} allocated
            (limit {formatMb(memory.jsHeapSizeLimit)}). Images, video and GPU memory aren't included.
        </Paragraph>
    );
}

const settings = definePluginSettings({
    readout: {
        type: OptionType.COMPONENT,
        component: ResourceReadout
    },
    disableAnimations: {
        type: OptionType.BOOLEAN,
        description: "Turn off CSS animations and transitions",
        default: true,
        onChange: update
    },
    disableBlur: {
        type: OptionType.BOOLEAN,
        description: "Turn off background blur effects, which are expensive for the GPU",
        default: true,
        onChange: update
    },
    hideAvatarDecorations: {
        type: OptionType.BOOLEAN,
        description: "Hide avatar decorations",
        default: true,
        onChange: update
    },
    hideProfileEffects: {
        type: OptionType.BOOLEAN,
        description: "Hide animated profile effects",
        default: true,
        onChange: update
    },
    hideNameplates: {
        type: OptionType.BOOLEAN,
        description: "Hide member list nameplates",
        default: false,
        onChange: update
    }
});

export default definePlugin({
    name: "LowResourceMode",
    description: "Cut animations, blur and decorations to lower CPU and GPU usage, and show how much memory Discord is using. For GIFs and animated emoji, also turn those off in Discord's Accessibility settings",
    tags: ["Appearance", "Utility"],
    authors: [Devs.BallisticOK],
    settings,

    start: update,

    stop() {
        setDynamicStyle(STYLE_ID, null);
    }
});
