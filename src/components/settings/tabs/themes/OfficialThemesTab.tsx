/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Settings, useSettings } from "@api/Settings";
import { Paragraph } from "@components/Paragraph";
import { Section } from "@components/settings/Layout";
import { Switch } from "@components/Switch";
import { Text } from "@components/Text";
import { classNameFactory } from "@utils/css";
import { React } from "@webpack/common";

const cl = classNameFactory("rc-official-theme-");

interface OfficialTheme {
    id: string;
    name: string;
    description: string;
    author: string;
    colors: string[];
    css: string;
}

const OFFICIAL_THEMES: OfficialTheme[] = [
    {
        id: "rustcord-midnight",
        name: "Midnight",
        description: "True-black AMOLED with neon purple glow effects and gradient accents",
        author: "RustCord",
        colors: ["#000000", "#0a0014", "#7c3aed", "#a78bfa", "#c4b5fd"],
        css: `:root {
    --background-primary: #000000;
    --background-secondary: #0a0014;
    --background-secondary-alt: #0a0014;
    --background-tertiary: #000000;
    --background-floating: #110022;
    --background-modifier-hover: rgba(124, 58, 237, 0.12);
    --background-modifier-active: rgba(124, 58, 237, 0.2);
    --background-modifier-selected: rgba(124, 58, 237, 0.24);
    --background-modifier-accent: rgba(167, 139, 250, 0.1);
    --channeltextarea-background: #0a0014;
    --brand-500: #7c3aed;
    --brand-560: #6d28d9;
    --brand-600: #5b21b6;
    --interactive-active: #c4b5fd;
    --text-link: #a78bfa;
    --header-primary: #ede9fe;
    --header-secondary: #a78bfa;
    --text-normal: #ddd6fe;
    --text-muted: #6b5b95;
    --scrollbar-thin-thumb: #2e1065;
    --scrollbar-auto-thumb: #2e1065;
    --status-positive: #7c3aed;
}

[class*="app-"] {
    background: linear-gradient(135deg, #000000 0%, #0a0020 50%, #10002b 100%) !important;
}

[class*="sidebar_"] {
    background: linear-gradient(180deg, rgba(124, 58, 237, 0.05) 0%, transparent 100%) !important;
    border-right: 1px solid rgba(124, 58, 237, 0.15) !important;
}

[class*="chat_"] {
    background: transparent !important;
}

[class*="chatContent_"] {
    background: transparent !important;
}

[class*="panels_"] {
    background: rgba(0, 0, 0, 0.6) !important;
    border-top: 1px solid rgba(124, 58, 237, 0.2) !important;
}

[class*="form_"] [class*="channelTextArea_"] {
    border: 1px solid rgba(124, 58, 237, 0.3) !important;
    background: rgba(10, 0, 20, 0.8) !important;
    border-radius: 12px !important;
}

[class*="form_"] [class*="channelTextArea_"]:focus-within {
    border-color: rgba(124, 58, 237, 0.6) !important;
    box-shadow: 0 0 15px rgba(124, 58, 237, 0.15), inset 0 0 15px rgba(124, 58, 237, 0.05) !important;
}

[class*="message_"]:hover {
    background: rgba(124, 58, 237, 0.06) !important;
}

[class*="mentioned_"] {
    background: rgba(124, 58, 237, 0.08) !important;
    border-left-color: #7c3aed !important;
}

[class*="button_"][class*="lookFilled_"] {
    background: linear-gradient(135deg, #7c3aed, #6d28d9) !important;
}

[class*="unreadBar_"] {
    background: linear-gradient(90deg, #7c3aed, #a78bfa) !important;
}

::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #2e1065, #1e0a4a) !important;
    border-radius: 4px !important;
}

[class*="avatar_"] img {
    box-shadow: 0 0 8px rgba(124, 58, 237, 0.3);
}

[class*="nameTag_"], [class*="username_"] {
    text-shadow: 0 0 20px rgba(167, 139, 250, 0.2);
}`
    },
    {
        id: "rustcord-sakura",
        name: "Sakura",
        description: "Cherry blossom pinks with petal-soft gradients and warm glows",
        author: "RustCord",
        colors: ["#1a0f18", "#2d1526", "#db2777", "#f472b6", "#fce7f3"],
        css: `:root {
    --background-primary: #1a0f18;
    --background-secondary: #241320;
    --background-secondary-alt: #241320;
    --background-tertiary: #140b12;
    --background-floating: #2d1526;
    --background-modifier-hover: rgba(219, 39, 119, 0.1);
    --background-modifier-active: rgba(219, 39, 119, 0.18);
    --background-modifier-selected: rgba(219, 39, 119, 0.22);
    --background-modifier-accent: rgba(244, 114, 182, 0.08);
    --channeltextarea-background: #241320;
    --brand-500: #db2777;
    --brand-560: #be185d;
    --brand-600: #9d174d;
    --interactive-active: #fbcfe8;
    --text-link: #f472b6;
    --header-primary: #fce7f3;
    --header-secondary: #f9a8d4;
    --text-normal: #fce7f3;
    --text-muted: #9d7a8a;
    --scrollbar-thin-thumb: #4a1942;
    --scrollbar-auto-thumb: #4a1942;
}

[class*="app-"] {
    background: linear-gradient(160deg, #1a0f18 0%, #2d1028 40%, #1a0f18 100%) !important;
}

[class*="sidebar_"] {
    background: linear-gradient(180deg, rgba(219, 39, 119, 0.06) 0%, rgba(244, 114, 182, 0.02) 100%) !important;
    border-right: 1px solid rgba(219, 39, 119, 0.12) !important;
}

[class*="chat_"], [class*="chatContent_"] {
    background: transparent !important;
}

[class*="panels_"] {
    background: rgba(20, 11, 18, 0.7) !important;
    border-top: 1px solid rgba(219, 39, 119, 0.15) !important;
}

[class*="form_"] [class*="channelTextArea_"] {
    border: 1px solid rgba(219, 39, 119, 0.25) !important;
    background: rgba(36, 19, 32, 0.9) !important;
    border-radius: 12px !important;
}

[class*="form_"] [class*="channelTextArea_"]:focus-within {
    border-color: rgba(244, 114, 182, 0.5) !important;
    box-shadow: 0 0 20px rgba(219, 39, 119, 0.12), inset 0 0 10px rgba(219, 39, 119, 0.04) !important;
}

[class*="message_"]:hover {
    background: rgba(219, 39, 119, 0.05) !important;
}

[class*="mentioned_"] {
    background: rgba(219, 39, 119, 0.08) !important;
    border-left-color: #db2777 !important;
}

[class*="button_"][class*="lookFilled_"] {
    background: linear-gradient(135deg, #db2777, #be185d) !important;
}

[class*="unreadBar_"] {
    background: linear-gradient(90deg, #db2777, #f472b6) !important;
}

[class*="header_"][class*="container_"] {
    background: linear-gradient(90deg, rgba(219, 39, 119, 0.08), transparent) !important;
    border-bottom: 1px solid rgba(219, 39, 119, 0.1) !important;
}

::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #4a1942, #3d1038) !important;
    border-radius: 4px !important;
}

[class*="avatar_"] img {
    box-shadow: 0 0 8px rgba(219, 39, 119, 0.25);
}`
    },
    {
        id: "rustcord-ocean",
        name: "Ocean",
        description: "Deep sea atmosphere with animated wave gradients and bioluminescent highlights",
        author: "RustCord",
        colors: ["#040d1a", "#0a1930", "#0891b2", "#22d3ee", "#67e8f9"],
        css: `:root {
    --background-primary: #040d1a;
    --background-secondary: #0a1930;
    --background-secondary-alt: #0a1930;
    --background-tertiary: #030a12;
    --background-floating: #0d2040;
    --background-modifier-hover: rgba(8, 145, 178, 0.1);
    --background-modifier-active: rgba(8, 145, 178, 0.18);
    --background-modifier-selected: rgba(8, 145, 178, 0.22);
    --background-modifier-accent: rgba(103, 232, 249, 0.08);
    --channeltextarea-background: #0a1930;
    --brand-500: #0891b2;
    --brand-560: #0e7490;
    --brand-600: #155e75;
    --interactive-active: #67e8f9;
    --text-link: #22d3ee;
    --header-primary: #ecfeff;
    --header-secondary: #67e8f9;
    --text-normal: #cffafe;
    --text-muted: #4a8a9a;
    --scrollbar-thin-thumb: #164e63;
    --scrollbar-auto-thumb: #164e63;
}

@keyframes rc-ocean-shift {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
}

[class*="app-"] {
    background: linear-gradient(135deg, #030a12 0%, #0a1930 25%, #0c2340 50%, #0a1930 75%, #040d1a 100%) !important;
    background-size: 400% 400% !important;
    animation: rc-ocean-shift 30s ease infinite !important;
}

[class*="sidebar_"] {
    background: linear-gradient(180deg, rgba(8, 145, 178, 0.06) 0%, rgba(6, 95, 120, 0.02) 100%) !important;
    border-right: 1px solid rgba(8, 145, 178, 0.12) !important;
}

[class*="chat_"], [class*="chatContent_"] {
    background: transparent !important;
}

[class*="panels_"] {
    background: rgba(3, 10, 18, 0.8) !important;
    border-top: 1px solid rgba(8, 145, 178, 0.15) !important;
    backdrop-filter: blur(10px);
}

[class*="form_"] [class*="channelTextArea_"] {
    border: 1px solid rgba(8, 145, 178, 0.25) !important;
    background: rgba(10, 25, 48, 0.85) !important;
    border-radius: 12px !important;
    backdrop-filter: blur(8px);
}

[class*="form_"] [class*="channelTextArea_"]:focus-within {
    border-color: rgba(34, 211, 238, 0.5) !important;
    box-shadow: 0 0 20px rgba(8, 145, 178, 0.15), 0 0 40px rgba(8, 145, 178, 0.05) !important;
}

[class*="message_"]:hover {
    background: rgba(8, 145, 178, 0.06) !important;
}

[class*="mentioned_"] {
    background: rgba(8, 145, 178, 0.08) !important;
    border-left-color: #0891b2 !important;
}

[class*="button_"][class*="lookFilled_"] {
    background: linear-gradient(135deg, #0891b2, #0e7490) !important;
}

[class*="unreadBar_"] {
    background: linear-gradient(90deg, #0891b2, #22d3ee) !important;
}

[class*="header_"][class*="container_"] {
    background: linear-gradient(90deg, rgba(8, 145, 178, 0.06), transparent) !important;
    border-bottom: 1px solid rgba(8, 145, 178, 0.08) !important;
    backdrop-filter: blur(8px);
}

::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #164e63, #0e3a4a) !important;
    border-radius: 4px !important;
}

[class*="avatar_"] img {
    box-shadow: 0 0 10px rgba(34, 211, 238, 0.2);
}

[class*="guilds_"] {
    background: rgba(3, 10, 18, 0.6) !important;
    border-right: 1px solid rgba(8, 145, 178, 0.08) !important;
}`
    },
    {
        id: "rustcord-forest",
        name: "Forest",
        description: "Deep woodland greens with mossy textures and firefly-like accents",
        author: "RustCord",
        colors: ["#080e08", "#0f1a0f", "#16a34a", "#4ade80", "#bbf7d0"],
        css: `:root {
    --background-primary: #080e08;
    --background-secondary: #0f1a0f;
    --background-secondary-alt: #0f1a0f;
    --background-tertiary: #060a06;
    --background-floating: #142214;
    --background-modifier-hover: rgba(22, 163, 74, 0.1);
    --background-modifier-active: rgba(22, 163, 74, 0.18);
    --background-modifier-selected: rgba(22, 163, 74, 0.22);
    --background-modifier-accent: rgba(74, 222, 128, 0.08);
    --channeltextarea-background: #0f1a0f;
    --brand-500: #16a34a;
    --brand-560: #15803d;
    --brand-600: #166534;
    --interactive-active: #86efac;
    --text-link: #4ade80;
    --header-primary: #dcfce7;
    --header-secondary: #86efac;
    --text-normal: #bbf7d0;
    --text-muted: #5a8a6a;
    --scrollbar-thin-thumb: #14532d;
    --scrollbar-auto-thumb: #14532d;
}

[class*="app-"] {
    background: linear-gradient(170deg, #060a06 0%, #0a1a0a 30%, #0d1f0d 60%, #080e08 100%) !important;
}

[class*="sidebar_"] {
    background: linear-gradient(180deg, rgba(22, 163, 74, 0.05) 0%, rgba(20, 83, 45, 0.03) 100%) !important;
    border-right: 1px solid rgba(22, 163, 74, 0.1) !important;
}

[class*="chat_"], [class*="chatContent_"] {
    background: transparent !important;
}

[class*="panels_"] {
    background: rgba(6, 10, 6, 0.8) !important;
    border-top: 1px solid rgba(22, 163, 74, 0.12) !important;
}

[class*="form_"] [class*="channelTextArea_"] {
    border: 1px solid rgba(22, 163, 74, 0.2) !important;
    background: rgba(15, 26, 15, 0.9) !important;
    border-radius: 12px !important;
}

[class*="form_"] [class*="channelTextArea_"]:focus-within {
    border-color: rgba(74, 222, 128, 0.4) !important;
    box-shadow: 0 0 20px rgba(22, 163, 74, 0.1), inset 0 0 10px rgba(22, 163, 74, 0.03) !important;
}

[class*="message_"]:hover {
    background: rgba(22, 163, 74, 0.05) !important;
}

[class*="mentioned_"] {
    background: rgba(22, 163, 74, 0.08) !important;
    border-left-color: #16a34a !important;
}

[class*="button_"][class*="lookFilled_"] {
    background: linear-gradient(135deg, #16a34a, #15803d) !important;
}

[class*="unreadBar_"] {
    background: linear-gradient(90deg, #16a34a, #4ade80) !important;
}

[class*="header_"][class*="container_"] {
    background: linear-gradient(90deg, rgba(22, 163, 74, 0.05), transparent) !important;
    border-bottom: 1px solid rgba(22, 163, 74, 0.08) !important;
}

::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #14532d, #0a3a1a) !important;
    border-radius: 4px !important;
}

[class*="guilds_"] {
    background: rgba(6, 10, 6, 0.7) !important;
}`
    },
    {
        id: "rustcord-ember",
        name: "Ember",
        description: "Molten orange gradients with smoldering glow effects and warm shadows",
        author: "RustCord",
        colors: ["#120804", "#1f100a", "#ea580c", "#fb923c", "#fed7aa"],
        css: `:root {
    --background-primary: #120804;
    --background-secondary: #1f100a;
    --background-secondary-alt: #1f100a;
    --background-tertiary: #0c0602;
    --background-floating: #2a1810;
    --background-modifier-hover: rgba(234, 88, 12, 0.1);
    --background-modifier-active: rgba(234, 88, 12, 0.18);
    --background-modifier-selected: rgba(234, 88, 12, 0.22);
    --background-modifier-accent: rgba(251, 146, 60, 0.08);
    --channeltextarea-background: #1f100a;
    --brand-500: #ea580c;
    --brand-560: #c2410c;
    --brand-600: #9a3412;
    --interactive-active: #fdba74;
    --text-link: #fb923c;
    --header-primary: #fff7ed;
    --header-secondary: #fed7aa;
    --text-normal: #fed7aa;
    --text-muted: #8a6a4a;
    --scrollbar-thin-thumb: #7c2d12;
    --scrollbar-auto-thumb: #7c2d12;
}

@keyframes rc-ember-pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 0.6; }
}

[class*="app-"] {
    background: linear-gradient(150deg, #0c0602 0%, #1a0c06 30%, #2a1208 60%, #120804 100%) !important;
}

[class*="app-"]::before {
    content: "";
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: 200px;
    background: linear-gradient(0deg, rgba(234, 88, 12, 0.06), transparent) !important;
    pointer-events: none;
    z-index: 0;
    animation: rc-ember-pulse 8s ease-in-out infinite;
}

[class*="sidebar_"] {
    background: linear-gradient(180deg, rgba(234, 88, 12, 0.05) 0%, rgba(154, 52, 18, 0.02) 100%) !important;
    border-right: 1px solid rgba(234, 88, 12, 0.12) !important;
}

[class*="chat_"], [class*="chatContent_"] {
    background: transparent !important;
}

[class*="panels_"] {
    background: rgba(12, 6, 2, 0.8) !important;
    border-top: 1px solid rgba(234, 88, 12, 0.15) !important;
}

[class*="form_"] [class*="channelTextArea_"] {
    border: 1px solid rgba(234, 88, 12, 0.25) !important;
    background: rgba(31, 16, 10, 0.9) !important;
    border-radius: 12px !important;
}

[class*="form_"] [class*="channelTextArea_"]:focus-within {
    border-color: rgba(251, 146, 60, 0.5) !important;
    box-shadow: 0 0 20px rgba(234, 88, 12, 0.12), 0 0 40px rgba(234, 88, 12, 0.04) !important;
}

[class*="message_"]:hover {
    background: rgba(234, 88, 12, 0.05) !important;
}

[class*="mentioned_"] {
    background: rgba(234, 88, 12, 0.08) !important;
    border-left-color: #ea580c !important;
}

[class*="button_"][class*="lookFilled_"] {
    background: linear-gradient(135deg, #ea580c, #c2410c) !important;
}

[class*="unreadBar_"] {
    background: linear-gradient(90deg, #ea580c, #fb923c) !important;
}

[class*="header_"][class*="container_"] {
    background: linear-gradient(90deg, rgba(234, 88, 12, 0.06), transparent) !important;
    border-bottom: 1px solid rgba(234, 88, 12, 0.08) !important;
}

::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #7c2d12, #5c1d0a) !important;
    border-radius: 4px !important;
}

[class*="guilds_"] {
    background: rgba(12, 6, 2, 0.7) !important;
}`
    },
    {
        id: "rustcord-frost",
        name: "Frost",
        description: "Frosted glass panels with icy blue highlights and subtle blur effects",
        author: "RustCord",
        colors: ["#0c1929", "#152238", "#3b82f6", "#60a5fa", "#93c5fd"],
        css: `:root {
    --background-primary: #0c1929;
    --background-secondary: #152238;
    --background-secondary-alt: #152238;
    --background-tertiary: #081220;
    --background-floating: #1a2d4a;
    --background-modifier-hover: rgba(59, 130, 246, 0.1);
    --background-modifier-active: rgba(59, 130, 246, 0.18);
    --background-modifier-selected: rgba(59, 130, 246, 0.22);
    --background-modifier-accent: rgba(96, 165, 250, 0.08);
    --channeltextarea-background: #152238;
    --brand-500: #3b82f6;
    --brand-560: #2563eb;
    --brand-600: #1d4ed8;
    --interactive-active: #93c5fd;
    --text-link: #60a5fa;
    --header-primary: #e2e8f0;
    --header-secondary: #94a3b8;
    --text-normal: #cbd5e1;
    --text-muted: #64748b;
    --scrollbar-thin-thumb: #1e3a5f;
    --scrollbar-auto-thumb: #1e3a5f;
}

[class*="app-"] {
    background: linear-gradient(135deg, #081220 0%, #0f1d33 40%, #152a48 70%, #0c1929 100%) !important;
}

[class*="sidebar_"] {
    background: rgba(21, 34, 56, 0.5) !important;
    backdrop-filter: blur(16px) saturate(1.2) !important;
    border-right: 1px solid rgba(59, 130, 246, 0.12) !important;
}

[class*="chat_"], [class*="chatContent_"] {
    background: transparent !important;
}

[class*="panels_"] {
    background: rgba(8, 18, 32, 0.6) !important;
    backdrop-filter: blur(16px) !important;
    border-top: 1px solid rgba(59, 130, 246, 0.12) !important;
}

[class*="form_"] [class*="channelTextArea_"] {
    border: 1px solid rgba(59, 130, 246, 0.2) !important;
    background: rgba(21, 34, 56, 0.6) !important;
    backdrop-filter: blur(12px) !important;
    border-radius: 12px !important;
}

[class*="form_"] [class*="channelTextArea_"]:focus-within {
    border-color: rgba(96, 165, 250, 0.45) !important;
    box-shadow: 0 0 20px rgba(59, 130, 246, 0.1), inset 0 0 15px rgba(59, 130, 246, 0.04) !important;
}

[class*="message_"]:hover {
    background: rgba(59, 130, 246, 0.05) !important;
    backdrop-filter: blur(4px);
}

[class*="mentioned_"] {
    background: rgba(59, 130, 246, 0.08) !important;
    border-left-color: #3b82f6 !important;
}

[class*="button_"][class*="lookFilled_"] {
    background: linear-gradient(135deg, #3b82f6, #2563eb) !important;
    box-shadow: 0 2px 10px rgba(59, 130, 246, 0.25) !important;
}

[class*="unreadBar_"] {
    background: linear-gradient(90deg, #3b82f6, #60a5fa) !important;
}

[class*="header_"][class*="container_"] {
    background: rgba(21, 34, 56, 0.4) !important;
    backdrop-filter: blur(16px) !important;
    border-bottom: 1px solid rgba(59, 130, 246, 0.08) !important;
}

::-webkit-scrollbar-thumb {
    background: rgba(59, 130, 246, 0.25) !important;
    border-radius: 4px !important;
}

[class*="guilds_"] {
    background: rgba(8, 18, 32, 0.5) !important;
    backdrop-filter: blur(12px) !important;
}

[class*="avatar_"] img {
    box-shadow: 0 0 8px rgba(59, 130, 246, 0.2);
}

[class*="searchBar_"] {
    background: rgba(21, 34, 56, 0.5) !important;
    backdrop-filter: blur(8px) !important;
    border: 1px solid rgba(59, 130, 246, 0.1) !important;
}`
    }
];

function themeFileName(id: string) {
    return `${id}.theme.css`;
}

function makeThemeCss(theme: OfficialTheme) {
    return `/**
 * @name ${theme.name}
 * @description ${theme.description}
 * @author ${theme.author}
 * @version 1.0.0
 */

${theme.css}
`;
}

async function installTheme(theme: OfficialTheme) {
    const fileName = themeFileName(theme.id);
    const css = makeThemeCss(theme);
    await RustCordNative.themes.uploadTheme(fileName, css);
    if (!Settings.enabledThemes.includes(fileName)) {
        Settings.enabledThemes = [...Settings.enabledThemes, fileName];
    }
}

async function uninstallTheme(theme: OfficialTheme) {
    const fileName = themeFileName(theme.id);
    Settings.enabledThemes = Settings.enabledThemes.filter(t => t !== fileName);
    await RustCordNative.themes.deleteTheme(fileName);
}

function ThemePreviewCard({ theme }: { theme: OfficialTheme; }) {
    const settings = useSettings(["enabledThemes"]);
    const installed = settings.enabledThemes.includes(themeFileName(theme.id));

    const [bg, sidebar, accent, highlight, text] = theme.colors;

    return (
        <div className={cl("card")}>
            <div className={cl("preview")} style={{
                background: `linear-gradient(135deg, ${bg}, ${sidebar})`,
            }}>
                <div className={cl("preview-sidebar")} style={{ background: `linear-gradient(180deg, ${sidebar}, ${bg})`, borderRight: `1px solid ${accent}33` }}>
                    <div className={cl("preview-circle")} style={{ background: accent }} />
                    <div className={cl("preview-circle")} style={{ background: `${highlight}88` }} />
                    <div className={cl("preview-circle")} style={{ background: `${highlight}44` }} />
                </div>
                <div className={cl("preview-chat")}>
                    <div className={cl("preview-line")} style={{ background: `${text}88`, width: "70%" }} />
                    <div className={cl("preview-line")} style={{ background: `${text}55`, width: "50%" }} />
                    <div className={cl("preview-line")} style={{ background: `${text}33`, width: "80%" }} />
                    <div className={cl("preview-input")} style={{ border: `1px solid ${accent}44`, background: `${sidebar}cc` }} />
                </div>
            </div>
            <div className={cl("info")}>
                <div className={cl("header")}>
                    <Text weight="semibold" defaultColor={false} className={cl("name")}>
                        {theme.name}
                    </Text>
                    <Switch
                        checked={installed}
                        onChange={async checked => {
                            if (checked) await installTheme(theme);
                            else await uninstallTheme(theme);
                        }}
                    />
                </div>
                <Paragraph defaultColor={false} className={cl("description")}>
                    {theme.description}
                </Paragraph>
            </div>
        </div>
    );
}

export function OfficialThemesTab() {
    return (
        <Section title={`Official Themes (${OFFICIAL_THEMES.length})`} description="Curated themes by the RustCord team. Toggle to install or remove.">
            <div className={cl("grid")}>
                {OFFICIAL_THEMES.map(theme => (
                    <ThemePreviewCard key={theme.id} theme={theme} />
                ))}
            </div>
        </Section>
    );
}
