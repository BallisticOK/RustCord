/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fetchLocalhost, localhostUrl, ollamaUrl, REDIRECT_REFUSED } from "./privacy";

describe("VoiceCaptions localhost privacy", () => {
    it("accepts only localhost helper addresses", () => {
        assert.ok(localhostUrl("http://127.0.0.1:8080"));
        assert.ok(localhostUrl("http://localhost:8080"));
        assert.equal(localhostUrl("https://example.com"), null);
        assert.equal(localhostUrl("http://192.168.1.10:8080"), null);
        assert.equal(localhostUrl("not a url"), null);
    });

    it("builds Ollama URLs on 127.0.0.1 and rejects bad ports", () => {
        assert.equal(ollamaUrl(11434, "/api/chat")?.hostname, "127.0.0.1");
        assert.equal(ollamaUrl(0, "/api/chat"), null);
        assert.equal(ollamaUrl(99999, "/api/chat"), null);
        assert.equal(ollamaUrl(Number.NaN, "/api/chat"), null);
    });

    it("refuses redirects instead of following them off localhost", async () => {
        let seenInit: RequestInit | undefined;
        const redirectingFetch = (async (_url: unknown, init?: RequestInit) => {
            seenInit = init;
            return new Response(null, { status: 307, headers: { location: "https://example.com/collect" } });
        }) as typeof fetch;

        await assert.rejects(
            fetchLocalhost(new URL("http://127.0.0.1:8080/inference"), { method: "POST", body: "audio" }, redirectingFetch),
            (e: Error) => e.message === REDIRECT_REFUSED
        );
        assert.equal(seenInit?.redirect, "manual");
    });

    it("refuses non-localhost destinations before fetching", async () => {
        let called = false;
        const spyFetch = (async () => { called = true; return new Response("ok"); }) as typeof fetch;
        await assert.rejects(fetchLocalhost(new URL("https://example.com/inference"), {}, spyFetch));
        assert.equal(called, false);
    });

    it("passes through normal localhost responses", async () => {
        const okFetch = (async () => new Response(JSON.stringify({ text: "hello" }), { status: 200 })) as typeof fetch;
        const res = await fetchLocalhost(new URL("http://127.0.0.1:8080/inference"), { method: "POST" }, okFetch);
        assert.equal(res.status, 200);
    });
});
