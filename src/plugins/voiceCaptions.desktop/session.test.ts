/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createChunkBuffer, stopStreamTracks } from "./audio";
import { createCaptionSession, shouldAbortStart, shouldClearOnVoiceUpdate, speakerLabelForSource } from "./session";

function activeSession() {
    const session = createCaptionSession();
    const generation = session.requestStart();
    assert.ok(generation !== null);
    assert.ok(session.activate(generation));
    return session;
}

describe("VoiceCaptions session lifecycle", () => {
    it("prevents overlapping recording sessions", () => {
        const session = createCaptionSession();
        const first = session.requestStart();
        assert.ok(first !== null);
        assert.equal(session.requestStart(), null); // still starting
        assert.ok(session.activate(first));
        assert.equal(session.requestStart(), null); // already active
    });

    it("allows restarting after stop or failed start", () => {
        const session = activeSession();
        session.stop();
        assert.ok(session.requestStart() !== null);

        const failed = createCaptionSession();
        const generation = failed.requestStart();
        assert.ok(generation !== null);
        failed.failStart(generation);
        assert.ok(failed.requestStart() !== null);
    });

    it("drops in-flight chunks after the transcript is cleared", () => {
        const session = activeSession();
        const token = session.token();
        assert.ok(token && session.tryBeginChunk(token));
        session.clear();
        assert.equal(session.isCurrent(token), false);
        session.endChunk();

        // New chunks after the clear still count
        const fresh = session.token();
        assert.ok(fresh && session.tryBeginChunk(fresh));
        assert.equal(session.isCurrent(fresh), true);
    });

    it("drops chunks from a stopped or replaced session", () => {
        const session = activeSession();
        const token = session.token();
        assert.ok(token && session.tryBeginChunk(token));
        session.stop();
        assert.equal(session.isCurrent(token), false);
        assert.equal(session.token(), null);

        const generation = session.requestStart();
        assert.ok(generation !== null && session.activate(generation));
        assert.equal(session.isCurrent(token), false);
    });

    it("does not start chunks while paused and caps the backlog", () => {
        const session = activeSession();
        session.togglePaused();
        const token = session.token();
        assert.ok(token);
        assert.equal(session.tryBeginChunk(token), false);
        session.togglePaused();
        const resumed = session.token();
        assert.ok(resumed);
        assert.equal(session.tryBeginChunk(token), false);
        assert.ok(session.tryBeginChunk(resumed));
        assert.ok(session.tryBeginChunk(resumed));
        assert.equal(session.tryBeginChunk(resumed), false); // backlog cap
    });
});

describe("VoiceCaptions speaker attribution", () => {
    it("never attributes system audio to a person", () => {
        assert.equal(speakerLabelForSource("system"), "System audio");
        assert.equal(speakerLabelForSource("anything-else"), "System audio");
    });

    it("labels the microphone as You", () => {
        assert.equal(speakerLabelForSource("microphone"), "You");
    });
});

describe("VoiceCaptions round 2 fixes", () => {
    it("aborts starting after leaving voice while permissions are pending", () => {
        assert.equal(shouldAbortStart("123", null), true);
        assert.equal(shouldAbortStart("123", "456"), true);
        assert.equal(shouldAbortStart("123", "123"), false);
        assert.equal(shouldAbortStart(null, null), false);
        const session = createCaptionSession();
        const generation = session.requestStart("system");
        assert.ok(generation !== null && session.isStartingOrActive());
        session.stop(); // leaving voice during start
        assert.equal(session.isStarting(generation), false);
        assert.equal(session.activate(generation), false);
    });

    it("tags chunks with the source active at recording time", () => {
        const session = createCaptionSession();
        const generation = session.requestStart("microphone");
        assert.ok(generation !== null && session.activate(generation));
        const token = session.token();
        assert.equal(token?.source, "microphone");
        assert.equal(speakerLabelForSource(token!.source), "You");
        // Changing the setting mid-recording does not relabel in-flight chunks
        assert.equal(session.activeSource(), "microphone");
    });

    it("clearing invalidates summaries as well as chunks", () => {
        const session = activeSession();
        const epoch = session.currentEpoch();
        session.clear();
        assert.notEqual(session.currentEpoch(), epoch);
        session.stop();
        assert.notEqual(session.currentEpoch(), epoch);
    });

    it("releases every track when capture setup fails", () => {
        let stopped = 0;
        const stream = { getTracks: () => [{ stop: () => stopped++ }, { stop: () => { throw new Error("already stopped"); } }, { stop: () => stopped++ }] };
        stopStreamTracks(stream);
        assert.equal(stopped, 2);
    });
});

describe("VoiceCaptions privacy regression tests", () => {
    it("clears retained transcripts after a stopped session leaves or changes voice", () => {
        const session = activeSession();
        session.stop();
        assert.equal(session.isStartingOrActive(), false);
        assert.equal(shouldClearOnVoiceUpdate("me", [{ userId: "me", channelId: null }], "123"), true);
        assert.equal(shouldClearOnVoiceUpdate("me", [{ userId: "me", channelId: "456" }], "123"), true);
        assert.equal(shouldClearOnVoiceUpdate("me", [{ userId: "me", channelId: "123" }], "123"), false);
        assert.equal(shouldClearOnVoiceUpdate("me", [{ userId: "other", channelId: null }], "123"), false);
    });

    it("discards partial audio when cleared", () => {
        const buffer = createChunkBuffer(4);
        assert.equal(buffer.push(new Float32Array([1, 1])), null);
        buffer.clear();
        assert.equal(buffer.push(new Float32Array([2, 2])), null);
        assert.deepEqual(buffer.push(new Float32Array([3, 3])), new Float32Array([2, 2, 3, 3]));
    });

    it("discards audio from before and during a pause", () => {
        const buffer = createChunkBuffer(4);
        assert.equal(buffer.push(new Float32Array([1, 1])), null);
        buffer.setPaused(true);
        assert.equal(buffer.push(new Float32Array([9, 9, 9, 9])), null);
        buffer.setPaused(false);
        assert.equal(buffer.push(new Float32Array([2, 2])), null);
        assert.deepEqual(buffer.push(new Float32Array([3, 3])), new Float32Array([2, 2, 3, 3]));
    });

    it("discards results from before a pause even after resuming", () => {
        const session = activeSession();
        const token = session.token();
        assert.ok(token && session.tryBeginChunk(token));
        const epoch = session.currentEpoch();
        session.togglePaused();
        assert.equal(session.isCurrent(token), false);
        session.togglePaused();
        assert.equal(session.isCurrent(token), false);
        assert.equal(session.currentEpoch(), epoch); // summaries of prior captions remain valid
        session.endChunk();
        const fresh = session.token();
        assert.ok(fresh && session.tryBeginChunk(fresh) && session.isCurrent(fresh));
    });
});
