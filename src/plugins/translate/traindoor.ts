/*
 * RustCord, a modification for Discord's desktop app
 * Copyright (c) 2026 0x00sec and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/*
 * TrainDoor is a constructed language by cachenetworks (MIT):
 *   https://github.com/cachenetworks/TrainDoor
 * Every word has a code written with just two words: "Train" and "Door".
 * We bundle a small common-words subset for offline use, and can optionally
 * download the full public dictionary (opt-in) for complete coverage. Only a
 * GET of that public file is ever made — none of your message text is sent.
 */

import { showToast } from "@webpack/common";

import { TRAINDOOR_SUBSET } from "./traindoorData";

const FULL_DICT_URL = "https://cachenetworks.github.io/TrainDoor/dictionary.json";

/** entry separator / sentence separator, from TrainDoor's grammar */
const ENTRY_SEP = " / ";
const SENTENCE_SEP = " // ";
/** longest multi-word phrase we try to match in the dictionary */
const MAX_PHRASE_WORDS = 4;

let fullDict: Record<string, string> | null = null;
let fullDictPromise: Promise<Record<string, string> | null> | null = null;
let warnedOffline = false;

function flatten(json: any): Record<string, string> {
    const out: Record<string, string> = {};
    const cats = json?.categories;
    if (cats && typeof cats === "object") {
        for (const entries of Object.values(cats)) {
            if (entries && typeof entries === "object") {
                for (const [word, code] of Object.entries(entries as Record<string, unknown>)) {
                    if (typeof code === "string") out[word.toLowerCase()] = code;
                }
            }
        }
    }
    return out;
}

async function loadFullDict(): Promise<Record<string, string> | null> {
    if (fullDict) return fullDict;
    if (fullDictPromise) return fullDictPromise;

    fullDictPromise = (async () => {
        try {
            const res = await fetch(FULL_DICT_URL, { cache: "force-cache" });
            if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
            const dict = flatten(await res.json());
            if (!Object.keys(dict).length) throw new Error("empty dictionary");
            fullDict = dict;
            return fullDict;
        } catch (e) {
            if (!warnedOffline) {
                warnedOffline = true;
                showToast({
                    text: "Couldn't download the full TrainDoor dictionary — using the bundled word set.",
                    variant: "critical"
                });
            }
            console.warn("[FunTranslate] TrainDoor full dictionary fetch failed:", e);
            return null;
        } finally {
            fullDictPromise = null;
        }
    })();

    return fullDictPromise;
}

/** Encode one sentence's worth of words using the active dictionary. */
function encodeSentence(words: string[], dict: Record<string, string>): string {
    const parts: string[] = [];
    let i = 0;

    while (i < words.length) {
        let matched = false;

        // greedy: try the longest multi-word phrase first (e.g. "i love you")
        for (let n = Math.min(MAX_PHRASE_WORDS, words.length - i); n >= 1; n--) {
            const phrase = words.slice(i, i + n).join(" ");
            const code = dict[phrase];
            if (code !== undefined) {
                parts.push(code);
                i += n;
                matched = true;
                break;
            }
        }

        if (!matched) {
            // unknown word: TrainDoor can't speak it, so pass it through unchanged
            parts.push(words[i]);
            i++;
        }
    }

    return parts.join(ENTRY_SEP);
}

export async function encodeTrainDoor(text: string): Promise<string> {
    // Prefer the full public dictionary (downloaded once, cached) so most words
    // actually translate; fall back to the bundled subset if it can't be fetched.
    const full = await loadFullDict();
    const dict = full ?? TRAINDOOR_SUBSET;

    // split into sentences on . ! ? then into cleaned words
    const sentences = text
        .toLowerCase()
        .split(/(?<=[.!?])\s+/)
        .map(s => s.replace(/[^a-z0-9'\s]/g, " ").trim().split(/\s+/).filter(Boolean))
        .filter(words => words.length);

    if (!sentences.length) return "";

    return sentences.map(words => encodeSentence(words, dict)).join(SENTENCE_SEP);
}
