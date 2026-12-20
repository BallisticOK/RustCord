/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Caption session lifecycle. A generation counter invalidates work from
// stopped or replaced sessions, and an epoch counter invalidates in-flight
// chunks when the transcript is cleared, so stale async results can never
// repopulate a cleared transcript or leak into a later session.

export interface ChunkToken {
    generation: number;
    epoch: number;
    pauseRevision: number;
    source: string;
}

export function createCaptionSession(maxInFlight = 2) {
    let state: "idle" | "starting" | "active" = "idle";
    let paused = false;
    let generation = 0;
    let epoch = 0;
    let pauseRevision = 0;
    let inFlight = 0;
    let source = "system";

    return {
        // Returns the new generation, or null if a session is already
        // starting/active so overlapping starts cannot both capture.
        requestStart(startSource = "system"): number | null {
            if (state !== "idle") return null;
            state = "starting";
            paused = false;
            source = startSource;
            return ++generation;
        },
        activate(gen: number): boolean {
            if (state !== "starting" || gen !== generation) return false;
            state = "active";
            return true;
        },
        failStart(gen: number) {
            if (state === "starting" && gen === generation) state = "idle";
        },
        isStarting(gen: number) {
            return state === "starting" && gen === generation;
        },
        stop() {
            state = "idle";
            paused = false;
            generation++;
            epoch++;
        },
        // Invalidate in-flight chunks/summaries without ending the session;
        // chunks arriving after the clear get the new epoch and still count.
        clear() {
            epoch++;
        },
        togglePaused() {
            if (state === "active") {
                paused = !paused;
                pauseRevision++;
            }
            return paused;
        },
        isActive: () => state === "active",
        isPaused: () => paused,
        currentEpoch: () => epoch,
        token(): ChunkToken | null {
            return state === "active" ? { generation, epoch, pauseRevision, source } : null;
        },
        tryBeginChunk(token: ChunkToken): boolean {
            if (state !== "active" || paused) return false;
            if (token.generation !== generation || token.epoch !== epoch || token.pauseRevision !== pauseRevision) return false;
            if (inFlight >= maxInFlight) return false;
            inFlight++;
            return true;
        },
        endChunk() {
            inFlight = Math.max(0, inFlight - 1);
        },
        isCurrent(token: ChunkToken): boolean {
            return state === "active" && !paused && token.generation === generation
                && token.epoch === epoch && token.pauseRevision === pauseRevision;
        },
        isStartingOrActive: () => state !== "idle",
        activeSource: () => source
    };
}

// System audio is a mix of voice chat, games and videos, so it is never
// attributed to a person. Only the microphone source is reliably "You".
export function speakerLabelForSource(source: string): string {
    return source === "microphone" ? "You" : "System audio";
}

// If captions were started from a voice channel, leaving (or moving) while
// permission/helper checks are pending must abort the start.
export function shouldAbortStart(startVoiceChannelId: string | null | undefined, currentVoiceChannelId: string | null | undefined): boolean {
    return !!startVoiceChannelId && currentVoiceChannelId !== startVoiceChannelId;
}

// Clear even after the user stopped capturing; a transcript can still exist.
export function shouldClearOnVoiceUpdate(userId: string | undefined, voiceStates: { userId: string; channelId?: string | null; }[], previousChannelId: string | null): boolean {
    return !!userId && voiceStates.some(state => state.userId === userId
        && (!state.channelId || (!!previousChannelId && state.channelId !== previousChannelId)));
}
