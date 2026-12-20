/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IpcMainInvokeEvent } from "electron";

import { fetchLocalhost, localhostUrl, ollamaUrl, REDIRECT_REFUSED } from "./privacy";

// Speech-to-text and summarisation both stay on this computer. The only
// endpoints this helper will talk to are localhost ones the user configured:
// a whisper.cpp-compatible server for transcription and Ollama for summaries.
// fetchLocalhost also refuses redirects, so audio/transcripts cannot be
// bounced to a remote server.

interface Result {
    text?: string;
    error?: string;
}

const redirectError = (e: unknown) => e instanceof Error && e.message === REDIRECT_REFUSED ? e.message : null;

export async function checkHelper(_: IpcMainInvokeEvent, helperUrl: string): Promise<{ ok: boolean; error?: string; }> {
    const base = localhostUrl(helperUrl);
    if (!base) return { ok: false, error: "The helper address must be a localhost URL, e.g. http://127.0.0.1:8080" };
    try {
        // whisper.cpp's server answers GET / with its web UI; any HTTP answer means something is listening
        await fetchLocalhost(base, { signal: AbortSignal.timeout(3000) });
        return { ok: true };
    } catch (e) {
        return { ok: false, error: redirectError(e) ?? "Nothing answered at that address. Is your local transcription helper running?" };
    }
}

export async function transcribe(_: IpcMainInvokeEvent, helperUrl: string, wavBase64: string, language: string): Promise<Result> {
    const base = localhostUrl(helperUrl);
    if (!base) return { error: "The helper address must be a localhost URL, e.g. http://127.0.0.1:8080" };

    try {
        const form = new FormData();
        form.append("file", new Blob([Buffer.from(wavBase64, "base64")], { type: "audio/wav" }), "chunk.wav");
        form.append("response_format", "json");
        if (language && language !== "auto") form.append("language", language);

        // whisper.cpp server endpoint; see the plugin README for setup
        const res = await fetchLocalhost(new URL("/inference", base), {
            method: "POST",
            body: form,
            signal: AbortSignal.timeout(60_000)
        });
        const body: any = await res.json().catch(() => null);
        if (!res.ok) return { error: `Transcription helper answered with error ${res.status}.` };

        const text = String(body?.text ?? "").trim();
        return { text };
    } catch (e) {
        return { error: redirectError(e) ?? "Couldn't reach the transcription helper. Is it still running?" };
    }
}

export async function listOllamaModels(_: IpcMainInvokeEvent, port: number): Promise<string[] | null> {
    const url = ollamaUrl(port, "/api/tags");
    if (!url) return null;
    try {
        const res = await fetchLocalhost(url, { signal: AbortSignal.timeout(5000) });
        const { models } = await res.json() as { models: { name: string; }[]; };
        return models.map(m => m.name);
    } catch {
        return null;
    }
}

export async function summarise(_: IpcMainInvokeEvent, port: number, model: string, transcript: string): Promise<Result> {
    const url = ollamaUrl(port, "/api/chat");
    if (!url) return { error: "The Ollama port in the plugin settings is not valid." };
    try {
        const res = await fetchLocalhost(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                model,
                stream: false,
                think: false,
                options: { num_ctx: Math.ceil(transcript.length / 2.5) + 1500, num_predict: 1500 },
                messages: [
                    {
                        role: "system",
                        content: "You summarise a Discord voice chat transcript. Be brief and concrete: what was discussed, any decisions or plans, and anything someone needs to do. Use speaker names when they are given. Do not invent details that are not in the transcript."
                    },
                    { role: "user", content: transcript }
                ]
            }),
            signal: AbortSignal.timeout(5 * 60_000)
        });
        const body: any = await res.json().catch(() => null);
        if (!res.ok) return { error: `Ollama said: ${body?.error ?? `error ${res.status}`}` };

        const answer = String(body?.message?.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/, "").trim();
        return answer ? { text: answer } : { error: "Ollama sent back an empty summary. Try again or pick another model." };
    } catch (e) {
        return { error: redirectError(e) ?? "Couldn't reach Ollama. Check that it's running on this computer." };
    }
}
