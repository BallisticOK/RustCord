/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IpcMainInvokeEvent } from "electron";

// Speech-to-text and summarisation both stay on this computer. The only
// endpoints this helper will talk to are localhost ones the user configured:
// a whisper.cpp-compatible server for transcription and Ollama for summaries.

interface Result {
    text?: string;
    error?: string;
}

function localhostUrl(raw: string): URL | null {
    try {
        const url = new URL(raw);
        if (url.protocol !== "http:" && url.protocol !== "https:") return null;
        if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname)) return null;
        return url;
    } catch {
        return null;
    }
}

export async function checkHelper(_: IpcMainInvokeEvent, helperUrl: string): Promise<{ ok: boolean; error?: string; }> {
    const base = localhostUrl(helperUrl);
    if (!base) return { ok: false, error: "The helper address must be a localhost URL, e.g. http://127.0.0.1:8080" };
    try {
        // whisper.cpp's server answers GET / with its web UI; any HTTP answer means something is listening
        await fetch(base, { signal: AbortSignal.timeout(3000) });
        return { ok: true };
    } catch {
        return { ok: false, error: "Nothing answered at that address. Is your local transcription helper running?" };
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
        const res = await fetch(new URL("/inference", base), {
            method: "POST",
            body: form,
            signal: AbortSignal.timeout(60_000)
        });
        const body: any = await res.json().catch(() => null);
        if (!res.ok) return { error: `Transcription helper answered with error ${res.status}.` };

        const text = String(body?.text ?? "").trim();
        return { text };
    } catch {
        return { error: "Couldn't reach the transcription helper. Is it still running?" };
    }
}

export async function listOllamaModels(_: IpcMainInvokeEvent, port: number): Promise<string[] | null> {
    try {
        const res = await fetch(`http://127.0.0.1:${Number(port)}/api/tags`, { signal: AbortSignal.timeout(5000) });
        const { models } = await res.json() as { models: { name: string; }[]; };
        return models.map(m => m.name);
    } catch {
        return null;
    }
}

export async function summarise(_: IpcMainInvokeEvent, port: number, model: string, transcript: string): Promise<Result> {
    try {
        const res = await fetch(`http://127.0.0.1:${Number(port)}/api/chat`, {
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
    } catch {
        return { error: "Couldn't reach Ollama. Check that it's running on this computer." };
    }
}
