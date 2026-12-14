/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import * as DataStore from "@api/DataStore";
import { importedFromVencord } from "@api/DataStore/vencordImport";
import { Settings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { Devs } from "@utils/constants";
import { RUSTCORD_LOGO } from "@utils/logo";
import definePlugin from "@utils/types";
import { createRoot, SettingsRouter, useEffect, useState } from "@webpack/common";
import type { Root } from "react-dom/client";

const SEEN_KEY = "RustCord_welcomeSeen";

interface Slide {
    emoji?: string;
    title: string;
    body: string;
}

function buildSlides(): Slide[] {
    const enabledPlugins = Object.values(Settings.plugins).filter(p => p?.enabled).length;

    return [
        {
            title: "Welcome to RustCord",
            body: "Your little corner of Discord. Same Discord you know, with a whole lot more you can make your own."
        },
        importedFromVencord
            ? { emoji: "📦", title: "We brought your stuff over", body: `Your ${enabledPlugins} plugins, their settings, your themes and your Quick CSS came across from Vencord. Cloud sync just needs setting up again.` }
            : { emoji: "🧩", title: "Over 170 plugins", body: "Open Settings → RustCord → Plugins and switch on whatever you like. Nothing changes until you do." },
        { emoji: "✨", title: "New in RustCord", body: "Bookmark messages, schedule messages for later, get alerts for keywords, focus mode, accessibility options and a low-resource mode." },
        { emoji: "🛠️", title: "Make your own plugins", body: "Turn on Plugin Dev Mode in the Plugins tab to load your own plugins. They run in a sandbox, so a plugin can only do what you allow." },
        { emoji: "🤖", title: "Bring your AI along", body: "Switch on the DiscordMCP plugin and apps like Claude and Codex can read your Discord. If one wants to send a message, you approve it first." }
    ];
}

function Welcome({ onClose }: { onClose(): void; }) {
    const [slides] = useState(buildSlides);
    const [index, setIndex] = useState(0);
    const [leaving, setLeaving] = useState(false);
    const isLast = index === slides.length - 1;
    const slide = slides[index];

    function close(openPlugins = false) {
        setLeaving(true);
        setTimeout(() => {
            onClose();
            if (openPlugins) SettingsRouter.openUserSettings("rustcord_plugins_panel");
        }, 300);
    }

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") close();
            else if (e.key === "ArrowRight") setIndex(i => Math.min(i + 1, slides.length - 1));
            else if (e.key === "ArrowLeft") setIndex(i => Math.max(i - 1, 0));
        };
        document.addEventListener("keydown", onKey, true);
        return () => document.removeEventListener("keydown", onKey, true);
    }, []);

    return (
        <div className={`vc-welcome-backdrop${leaving ? " vc-welcome-leaving" : ""}`} role="dialog" aria-modal="true" aria-label="Welcome to RustCord">
            <div className="vc-welcome-stars" aria-hidden="true" />
            <div className="vc-welcome-card">
                <button className="vc-welcome-skip" onClick={() => close()}>Skip</button>

                <div className="vc-welcome-slide" key={index}>
                    {index === 0
                        ? <img className="vc-welcome-logo" src={RUSTCORD_LOGO} alt="" />
                        : <div className="vc-welcome-emoji" aria-hidden="true">{slide.emoji}</div>}
                    <h1 className="vc-welcome-title">{slide.title}</h1>
                    <p className="vc-welcome-body">{slide.body}</p>
                </div>

                <div className="vc-welcome-dots" aria-hidden="true">
                    {slides.map((_, i) => (
                        <button key={i} className={`vc-welcome-dot${i === index ? " vc-welcome-dot-active" : ""}`} onClick={() => setIndex(i)} tabIndex={-1} />
                    ))}
                </div>

                <div className="vc-welcome-actions">
                    {index > 0 && <button className="vc-welcome-btn vc-welcome-btn-ghost" onClick={() => setIndex(index - 1)}>Back</button>}
                    {isLast && <button className="vc-welcome-btn vc-welcome-btn-ghost" onClick={() => close(true)}>Open plugins</button>}
                    <button className="vc-welcome-btn" autoFocus onClick={() => isLast ? close() : setIndex(index + 1)}>
                        {isLast ? "Let's go!" : "Next"}
                    </button>
                </div>
            </div>
        </div>
    );
}

let root: Root | undefined;
let checked = false;

function show() {
    const container = document.createElement("div");
    container.id = "vc-welcome-root";
    document.body.append(container);

    root = createRoot(container);
    root.render(
        <ErrorBoundary noop onError={hide}>
            <Welcome onClose={hide} />
        </ErrorBoundary>
    );
}

function hide() {
    root?.unmount();
    root = undefined;
    document.getElementById("vc-welcome-root")?.remove();
}

export default definePlugin({
    name: "RustCordWelcome",
    description: "Shows a welcome screen the first time RustCord starts",
    authors: [Devs.BallisticOK],
    required: true,
    hidden: true,

    flux: {
        async CONNECTION_OPEN() {
            // Fires again on every reconnect
            if (checked) return;
            checked = true;

            if (await DataStore.get(SEEN_KEY)) return;
            await DataStore.set(SEEN_KEY, Date.now());
            show();
        }
    },

    stop: hide
});
