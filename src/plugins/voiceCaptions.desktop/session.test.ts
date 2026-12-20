/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createCaptionSession, speakerLabelForSource } from "./session";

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
        assert.ok(session.tryBeginChunk(token));
        assert.ok(session.tryBeginChunk(token));
        assert.equal(session.tryBeginChunk(token), false); // backlog cap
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
