/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { messageFingerprint, ScamInput, scoreMessage, shouldAssessEdit, shouldReassessDismissed, snowflakeCreatedAt } from "./scoring";

const base: ScamInput = {
    content: "",
    authorId: "111111111111111111",
    authorNames: ["someone"],
    isFriend: false,
    isDM: true,
    now: Date.now()
};

describe("ScamShield scoring", () => {
    it("flags fake Nitro on a lookalike domain as high risk", () => {
        const verdict = scoreMessage({ ...base, content: "free nitro for everyone https://discorcl-gift.example/claim" });
        assert.equal(verdict.level, "high");
        assert.ok(verdict.links[0].suspicious);
    });

    it("flags QR login scams", () => {
        const verdict = scoreMessage({ ...base, content: "scan this QR code to log in and verify your account" });
        assert.ok(verdict.score >= 35);
    });

    it("flags double-extension attachments", () => {
        const verdict = scoreMessage({ ...base, content: "invoice attached", attachmentNames: ["invoice.pdf.exe"] });
        assert.ok(verdict.reasons.some(r => r.includes("double extension")));
    });

    it("flags impersonators copying a friend's name and avatar", () => {
        const verdict = scoreMessage({
            ...base,
            authorNames: ["mate"],
            authorAvatar: "abc",
            content: "check this https://example.com",
            friends: [{ id: "222222222222222222", names: ["mate"], avatar: "abc" }]
        });
        assert.equal(verdict.level, "high");
    });

    it("does not flag normal chat or legit links from friends", () => {
        assert.equal(scoreMessage({ ...base, isFriend: true, content: "gg, see you tomorrow" }).level, "none");
        const verdict = scoreMessage({ ...base, isFriend: true, content: "join us https://discord.gg/example and https://store.steampowered.com/app/1" });
        assert.equal(verdict.level, "none");
        assert.ok(verdict.links.every(l => !l.suspicious));
    });

    it("respects trusted domains", () => {
        const verdict = scoreMessage({
            ...base,
            content: "free nitro https://discorcl-gift.example/claim",
            trustedDomains: ["discorcl-gift.example"]
        });
        assert.ok(!verdict.links[0].suspicious);
    });

    it("decodes snowflake creation times", () => {
        const created = snowflakeCreatedAt("175928847299117063");
        assert.ok(created && created > 1420070400000 && created < Date.now());
        assert.equal(snowflakeCreatedAt("not-a-snowflake"), undefined);
    });
});

describe("ScamShield dismissed-message edits", () => {
    it("keeps a dismissal while the message is unchanged", () => {
        const dismissed = messageFingerprint("hello mate", []);
        assert.equal(shouldReassessDismissed(dismissed, "hello mate", []), false);
    });

    it("reassesses when content is edited into a scam", () => {
        const dismissed = messageFingerprint("hello mate", []);
        assert.equal(shouldReassessDismissed(dismissed, "free nitro https://discorcl-gift.example", []), true);
    });

    it("reassesses when attachments change", () => {
        const dismissed = messageFingerprint("see attached", ["photo.png"]);
        assert.equal(shouldReassessDismissed(dismissed, "see attached", ["photo.png.exe"]), true);
        assert.equal(shouldReassessDismissed(dismissed, "see attached", ["photo.png"]), false);
    });

    it("does not reassess messages that were never dismissed", () => {
        assert.equal(shouldReassessDismissed(undefined, "free nitro", []), false);
    });
});

describe("ScamShield edited-message reassessment", () => {
    it("reassesses any edited message, not just dismissed ones", () => {
        const before = messageFingerprint("hello mate", []);
        assert.equal(shouldAssessEdit(before, undefined, "free nitro https://discorcl-gift.example", []), true);
        assert.equal(shouldAssessEdit(undefined, undefined, "free nitro https://discorcl-gift.example", []), true);
    });

    it("skips unchanged updates to avoid duplicate notifications", () => {
        const fingerprint = messageFingerprint("free nitro https://discorcl-gift.example", []);
        assert.equal(shouldAssessEdit(fingerprint, undefined, "free nitro https://discorcl-gift.example", []), false);
    });

    it("keeps unchanged dismissals but reassesses changed ones", () => {
        const dismissed = messageFingerprint("hello mate", []);
        assert.equal(shouldAssessEdit(undefined, dismissed, "hello mate", []), false);
        assert.equal(shouldAssessEdit(undefined, dismissed, "scan this QR code to log in", []), true);
    });
});
