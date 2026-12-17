/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DATA_DIR } from "@main/utils/constants";
import { IpcMainInvokeEvent, safeStorage } from "electron";
import { existsSync } from "fs";
import { readFile, rm, writeFile } from "fs/promises";
import { join } from "path";

import type { Prompt } from "./transcript";

interface Result {
    text?: string;
    /** The answer hit the length limit */
    cutOff?: boolean;
    error?: string;
}

const CLAUDE_TIMEOUT_MS = 2 * 60_000;
const OLLAMA_TIMEOUT_MS = 5 * 60_000;
const OLLAMA_ANSWER_TOKENS = 1500;

// Encrypted with the system keychain and kept out of plugin settings, so it never ends up in a backup or Cloud sync
const KEY_FILE = join(DATA_DIR, "catchMeUp.key");

export function hasClaudeKey(_: IpcMainInvokeEvent) {
    return existsSync(KEY_FILE);
}

export async function saveClaudeKey(_: IpcMainInvokeEvent, key: string): Promise<{ error?: string; }> {
    if (!safeStorage.isEncryptionAvailable())
        return { error: "Your system has no keychain to keep the key safe in, so it wasn't saved." };

    try {
        await writeFile(KEY_FILE, safeStorage.encryptString(key.trim()), { mode: 0o600 });
        return {};
    } catch {
        return { error: "The key couldn't be saved." };
    }
}

export async function removeClaudeKey(_: IpcMainInvokeEvent) {
    await rm(KEY_FILE, { force: true });
}

async function readClaudeKey() {
    try {
        return safeStorage.decryptString(await readFile(KEY_FILE));
    } catch {
        return null;
    }
}

function describeFailure(e: unknown, name: string) {
    return e instanceof Error && e.name === "TimeoutError"
        ? `${name} took too long to answer.`
        : `Couldn't reach ${name}.`;
}

const CLAUDE_ERRORS: Record<number, string> = {
    401: "Claude didn't accept your API key. Check it in the plugin's settings.",
    403: "Your API key isn't allowed to use this model.",
    413: "That's too many messages for one summary. Lower the limit in the plugin's settings.",
    429: "You've hit your Claude API rate limit. Try again in a minute.",
    529: "Claude is busy right now. Try again in a minute."
};

export async function askClaude(_: IpcMainInvokeEvent, model: string, { system, text }: Prompt): Promise<Result> {
    const key = await readClaudeKey();
    if (!key) return { error: "Your API key couldn't be read. Add it again in the plugin's settings." };

    // Haiku has no fallback model
    const hasFallback = !model.startsWith("claude-haiku");

    try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-api-key": key,
                "anthropic-version": "2026-10-21",
                ...(hasFallback && { "anthropic-beta": "server-side-fallback-2026-07-01" })
            },
            body: JSON.stringify({
                model,
                max_tokens: 16000,
                output_config: { effort: "low" },
                system,
                messages: [{ role: "user", content: text }],
                ...(hasFallback && { fallbacks: "default" })
            }),
            signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS)
        });
        const body: any = await res.json().catch(() => null);

        if (!res.ok)
            return { error: CLAUDE_ERRORS[res.status] ?? body?.error?.message ?? `Claude answered with error ${res.status}.` };
        if (body?.stop_reason === "refusal")
            return { error: "Claude declined to summarise these messages." };

        const answer = (body?.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
        return answer
            ? { text: answer, cutOff: body.stop_reason === "max_tokens" }
            : { error: "Claude sent back an empty answer. Try again." };
    } catch (e) {
        return { error: describeFailure(e, "Claude") };
    }
}

export async function askOllama(_: IpcMainInvokeEvent, port: number, model: string, { system, text }: Prompt): Promise<Result> {
    try {
        const res = await fetch(`http://127.0.0.1:${Number(port)}/api/chat`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                model,
                stream: false,
                think: false,
                // Ollama drops the start of anything past its context size without saying so
                options: { num_ctx: Math.ceil((system.length + text.length) / 2.5) + OLLAMA_ANSWER_TOKENS, num_predict: OLLAMA_ANSWER_TOKENS },
                messages: [{ role: "system", content: system }, { role: "user", content: text }]
            }),
            signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS)
        });
        const body: any = await res.json().catch(() => null);

        if (!res.ok) return { error: `Ollama said: ${body?.error ?? `error ${res.status}`}` };

        const answer = String(body?.message?.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/, "").trim();
        return answer
            ? { text: answer, cutOff: body.done_reason === "length" }
            : { error: "Ollama sent back an empty answer. Try again or pick another model." };
    } catch (e) {
        return { error: `${describeFailure(e, "Ollama")} Check that it's running on this computer.` };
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
