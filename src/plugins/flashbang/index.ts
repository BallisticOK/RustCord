/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { MediaEngineStore, NotificationSettingsStore, StreamerModeStore, ThemeStore } from "@webpack/common";

const CHANCE = 0.05;
const VOLUME = 0.12;

const logger = new Logger("Flashbang");
let wasLight = false;

const isLight = () => ThemeStore.theme === "light";
const rememberTheme = () => { wasLight = isLight(); };

function isMuted() {
    return MediaEngineStore.isSelfDeaf()
        || NotificationSettingsStore.getDisableAllSounds()
        || (StreamerModeStore.enabled && StreamerModeStore.disableSounds);
}

/** A soft thump, then the ringing. Made on the spot, so there's no sound file to load. */
async function flashbang() {
    const ctx = new AudioContext();
    await ctx.resume();
    const now = ctx.currentTime;

    const master = new GainNode(ctx, { gain: VOLUME });
    master.connect(ctx.destination);

    const samples = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = samples.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;

    const bang = new AudioBufferSourceNode(ctx, { buffer: samples });
    bang.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 1400 })).connect(master);
    bang.start(now);

    const ring = new OscillatorNode(ctx, { type: "sine", frequency: 3800 });
    const ringGain = new GainNode(ctx, { gain: 0 });
    ringGain.gain.setValueAtTime(0, now + 0.05);
    ringGain.gain.linearRampToValueAtTime(0.25, now + 0.15);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    ring.connect(ringGain).connect(master);
    ring.start(now);
    ring.stop(now + 1.8);
    ring.onended = () => ctx.close();
}

export default definePlugin({
    name: "Flashbang",
    description: "Once in a while, switching Discord from dark to light mode comes with a quiet flashbang",
    tags: ["Fun", "Appearance"],
    authors: [Devs.BallisticOK],
    enabledByDefault: true,

    start() {
        rememberTheme();
        ThemeStore.addChangeListener(rememberTheme);
    },

    stop() {
        ThemeStore.removeChangeListener(rememberTheme);
    },

    flux: {
        // Only sent when you pick a theme yourself. Synced and system theme changes use other events
        SELECTIVELY_SYNCED_USER_SETTINGS_UPDATE({ changes }) {
            if (changes.appearance?.settings?.theme !== "light" || wasLight) return;

            // "Sync with computer" is switched off by a second event straight after this one
            setTimeout(() => {
                if (!isLight() || isMuted() || Math.random() >= CHANCE) return;
                flashbang().catch(e => logger.error("Couldn't play the flashbang", e));
            });
        }
    }
});
