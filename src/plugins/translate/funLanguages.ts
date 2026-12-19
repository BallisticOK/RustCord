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
 * "Fun languages": novelty local transforms that live alongside the real
 * translation services. They never touch the network (except the opt-in
 * TrainDoor dictionary download), so nothing you type leaves your device.
 */

import { encodeTrainDoor } from "./traindoor";

/** Fun-language codes are prefixed so they can't collide with real ISO codes. */
export const FUN_PREFIX = "fun:";

export interface FunLanguage {
    /** id without the prefix */
    id: string;
    /** shown in the language list */
    label: string;
    /** small icon shown next to the label */
    emoji: string;
    /** turns plain text into this language. May be async (TrainDoor can fetch). */
    transform(text: string): string | Promise<string>;
}

// ---- uwu ------------------------------------------------------------------

function uwuify(text: string): string {
    const faces = ["(・`ω´・)", ";;w;;", "owo", "UwU", ">w<", "^w^", "(ˆ ﻌ ˆ)♡", "x3"];
    return text
        .replace(/(?:r|l)/g, "w")
        .replace(/(?:R|L)/g, "W")
        .replace(/n([aeiou])/g, "ny$1")
        .replace(/N([aeiou])/g, "Ny$1")
        .replace(/N([AEIOU])/g, "NY$1")
        .replace(/ove/g, "uv")
        .replace(/([.!?]+)\s*/g, (_, p) => ` ${faces[Math.floor(Math.random() * faces.length)]} ${p} `)
        .trim();
}

// ---- mOcKiNg sPoNgEbOb ----------------------------------------------------

function mock(text: string): string {
    let upper = false;
    return [...text].map(ch => {
        if (!/[a-z]/i.test(ch)) return ch;
        upper = !upper;
        return upper ? ch.toUpperCase() : ch.toLowerCase();
    }).join("");
}

// ---- clap 👏 --------------------------------------------------------------

function clap(text: string): string {
    return text.trim().split(/\s+/).join(" 👏 ");
}

// ---- fullwidth ------------------------------------------------------------

function fullwidth(text: string): string {
    return [...text].map(ch => {
        const code = ch.charCodeAt(0);
        if (ch === " ") return "\u3000";
        if (code >= 0x21 && code <= 0x7e) return String.fromCharCode(code + 0xfee0);
        return ch;
    }).join("");
}

// ---- upside down ----------------------------------------------------------

const FLIP: Record<string, string> = {
    a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ",
    k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ",
    u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z",
    A: "∀", B: "𐐒", C: "Ɔ", D: "p", E: "Ǝ", F: "Ⅎ", G: "פ", H: "H", I: "I", J: "ſ",
    K: "ʞ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Q", R: "ꓤ", S: "S", T: "┴",
    U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z",
    "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ", "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0",
    ".": "˙", ",": "'", "'": ",", "\"": ",,", "?": "¿", "!": "¡", "(": ")", ")": "(",
    "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "&": "⅋", "_": "‾"
};

function upsideDown(text: string): string {
    return [...text].reverse().map(ch => FLIP[ch] ?? ch).join("");
}

// ---- l33t -----------------------------------------------------------------

const LEET: Record<string, string> = {
    a: "4", b: "8", e: "3", g: "6", i: "1", l: "1", o: "0", s: "5", t: "7", z: "2"
};

function leet(text: string): string {
    return [...text].map(ch => LEET[ch.toLowerCase()] ?? ch).join("");
}

// ---- morse ----------------------------------------------------------------

const MORSE: Record<string, string> = {
    a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....",
    i: "..", j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.", o: "---", p: ".--.",
    q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-",
    y: "-.--", z: "--..", "0": "-----", "1": ".----", "2": "..---", "3": "...--",
    "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
    ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--",
    "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...",
    ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", "_": "..--.-",
    "\"": ".-..-.", "$": "...-..-", "@": ".--.-."
};

function morse(text: string): string {
    return text.trim().toLowerCase().split(/\s+/)
        .map(word => [...word].map(ch => MORSE[ch] ?? ch).join(" "))
        .join(" / ");
}

// ---- pig latin ------------------------------------------------------------

function pigLatin(text: string): string {
    return text.replace(/[a-z]+/gi, word => {
        const m = word.match(/^([^aeiou]+)(.*)$/i);
        const cap = word[0] === word[0].toUpperCase();
        let out: string;
        if (/^[aeiou]/i.test(word)) {
            out = word + "way";
        } else if (m) {
            out = m[2] + m[1].toLowerCase() + "ay";
        } else {
            out = word + "ay";
        }
        return cap ? out[0].toUpperCase() + out.slice(1).toLowerCase() : out.toLowerCase();
    });
}

// ---- regional-indicator emoji letters -------------------------------------

function emojiLetters(text: string): string {
    return [...text.toLowerCase()].map(ch => {
        if (ch >= "a" && ch <= "z") {
            return String.fromCodePoint(0x1f1e6 + (ch.charCodeAt(0) - 97)) + "\u200b";
        }
        if (ch === " ") return "   ";
        return ch;
    }).join("");
}

// ---- zalgo (mild) ---------------------------------------------------------

const ZALGO_MARKS = [
    "\u0300", "\u0301", "\u0302", "\u0303", "\u0308", "\u030a", "\u0327",
    "\u0316", "\u0317", "\u0323", "\u0324", "\u0325", "\u032e", "\u0332"
];

function zalgo(text: string): string {
    return [...text].map(ch => {
        if (!/\w/.test(ch)) return ch;
        let out = ch;
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) out += ZALGO_MARKS[Math.floor(Math.random() * ZALGO_MARKS.length)];
        return out;
    }).join("");
}

// ---- enchanting table (Minecraft / Standard Galactic Alphabet) ------------
// SGA has no real Unicode, so this is a decorative rune approximation: it looks
// the part everywhere, but to read it as true SGA the viewer needs an SGA font.

const ENCHANT: Record<string, string> = {
    a: "ᔑ", b: "ʖ", c: "ᓵ", d: "↸", e: "ᒷ", f: "⎓", g: "⊣", h: "⍑", i: "╎",
    j: "⋮", k: "ꖌ", l: "ꖎ", m: "ᒲ", n: "リ", o: "𝙹", p: "¡", q: "ᑑ", r: "∷",
    s: "ϟ", t: "ℸ", u: "⚍", v: "⍊", w: "∴", x: "/", y: "||", z: "⨅"
};

function enchant(text: string): string {
    return [...text.toLowerCase()].map(ch => ENCHANT[ch] ?? ch).join("");
}

// ---- registry -------------------------------------------------------------

export const FUN_LANGUAGES: FunLanguage[] = [
    { id: "uwu", label: "UwU", emoji: "🥺", transform: uwuify },
    { id: "mock", label: "Mocking SpongeBob", emoji: "🧽", transform: mock },
    { id: "clap", label: "Clap", emoji: "👏", transform: clap },
    { id: "fullwidth", label: "Ｆｕｌｌｗｉｄｔｈ", emoji: "🅰️", transform: fullwidth },
    { id: "upsidedown", label: "Upside down", emoji: "🙃", transform: upsideDown },
    { id: "leet", label: "l33t 5p34k", emoji: "💾", transform: leet },
    { id: "zalgo", label: "Zalgo", emoji: "👹", transform: zalgo },
    { id: "morse", label: "Morse code", emoji: "📡", transform: morse },
    { id: "piglatin", label: "Pig Latin", emoji: "🐖", transform: pigLatin },
    { id: "emoji", label: "Emoji letters", emoji: "🔠", transform: emojiLetters },
    { id: "enchant", label: "Enchanting Table (Minecraft)", emoji: "📖", transform: enchant },
    { id: "traindoor", label: "TrainDoor", emoji: "🚆", transform: encodeTrainDoor }
];

const BY_ID = new Map(FUN_LANGUAGES.map(l => [l.id, l]));

/** Whether a stored language code refers to a fun language. */
export function isFunLanguage(code: string): boolean {
    return typeof code === "string" && code.startsWith(FUN_PREFIX);
}

/** code -> label map (with the fun prefix), for adding to the language list. */
export const FunLanguages: Record<string, string> = Object.fromEntries(
    FUN_LANGUAGES.map(l => [FUN_PREFIX + l.id, `${l.emoji}  ${l.label}`])
);

/** Human label for a fun code, e.g. "fun:uwu" -> "UwU". */
export function funLabel(code: string): string {
    const lang = BY_ID.get(code.slice(FUN_PREFIX.length));
    return lang ? lang.label : "Fun";
}

/** Apply a fun language to text. `code` includes the fun prefix. */
export async function applyFunLanguage(code: string, text: string): Promise<string> {
    const lang = BY_ID.get(code.slice(FUN_PREFIX.length));
    if (!lang) return text;
    return await lang.transform(text);
}
