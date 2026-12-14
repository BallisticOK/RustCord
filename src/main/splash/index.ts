/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { RendererSettings } from "@main/settings";
import { RUSTCORD_LOGO } from "@utils/logo";
import type { BrowserWindow, BrowserWindowConstructorOptions } from "electron";

// Discord's updater window ("Starting...", "Checking for updates...") lives in app.asar as a
// plain page: #splash > .splash-inner > img + .splash-text. It has its own preload, so it's
// restyled from here with CSS instead of through the renderer.
const css = `
html, body, #splash {
    background:
        radial-gradient(circle at 50% 38%, rgb(124 58 237 / 35%), transparent 60%),
        linear-gradient(160deg, #1b1030, #0d0a16) !important;
}

#splash .splash-inner img {
    content: url("${RUSTCORD_LOGO}");
    width: 116px;
    height: 116px;
    margin-bottom: 44px;
    border-radius: 26px;
    filter: drop-shadow(0 0 16px rgb(167 112 255 / 55%));
    animation: rc-splash-bob 2.4s ease-in-out infinite;
}

#splash .splash-text:not(.splash-build-override)::before {
    content: "RustCord";
    display: block;
    margin-bottom: 6px;
    color: #e0ccfa;
    font: 600 20px var(--primary-font);
    letter-spacing: .3px;
}

#splash .splash-text > span { color: #b9a6d6; }
#splash .splash-text > span.splash-status { color: #fff; }

#splash .progress .progress-bar .complete {
    background: linear-gradient(90deg, #8b5cf6, #38bdf8);
}

@keyframes rc-splash-bob {
    0%, 100% { transform: translateY(0) rotate(-2deg); }
    50% { transform: translateY(-6px) rotate(2deg); }
}
`;

export function isSplashWindow(options: BrowserWindowConstructorOptions | undefined) {
    return !!options?.webPreferences?.preload?.endsWith("splashScreenPreload.js");
}

export function brandSplashWindow(win: BrowserWindow) {
    if (RendererSettings.store.plugins?.RustCordLoadingScreen?.enabled === false) return;

    win.webContents.on("dom-ready", () => {
        win.webContents.insertCSS(css).catch(() => { });
    });
}
