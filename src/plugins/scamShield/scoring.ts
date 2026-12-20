/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Pure, local-only scam scoring. No message content ever leaves the client:
// this module only looks at the message it is handed and returns reasons.

export interface FriendIdentity {
    id: string;
    names: string[];
    avatar?: string | null;
}

export interface ScamInput {
    content: string;
    attachmentNames?: string[];
    authorId: string;
    authorNames: string[];
    authorAvatar?: string | null;
    accountCreatedAt?: number;
    isFriend: boolean;
    isBot?: boolean;
    isDM: boolean;
    friends?: FriendIdentity[];
    trustedDomains?: string[];
    now?: number;
}

export interface ScamLink {
    url: string;
    domain: string;
    suspicious: boolean;
}

export type RiskLevel = "none" | "low" | "medium" | "high";

export interface ScamVerdict {
    score: number;
    level: RiskLevel;
    reasons: string[];
    links: ScamLink[];
}

const LEGIT_DOMAINS = [
    "discord.com", "discord.gg", "discordapp.com", "discord.media", "discordcdn.com",
    "steampowered.com", "steamcommunity.com", "steamstatic.com",
    "epicgames.com", "roblox.com", "minecraft.net", "youtube.com", "youtu.be",
    "twitch.tv", "github.com", "google.com", "microsoft.com", "apple.com",
    "paypal.com", "binance.com", "coinbase.com"
];

const BRAND_WORDS = ["discord", "steam", "nitro", "epicgames", "roblox", "minecraft", "binance", "coinbase", "paypal"];

const SHORTENERS = new Set([
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "rb.gy", "cutt.ly", "shorturl.at",
    "is.gd", "v.gd", "ow.ly", "buff.ly", "rebrand.ly", "bl.ink", "short.io", "s.id"
]);

const RISKY_EXTENSIONS = new Set([
    "exe", "scr", "bat", "cmd", "com", "pif", "msi", "jar", "apk", "dmg", "pkg",
    "ps1", "vbs", "js", "jse", "wsf", "hta", "lnk", "reg", "dll", "iso", "img"
]);

const DAY = 24 * 60 * 60 * 1000;

function editDistance(a: string, b: string) {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) rows[0][j] = j;
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
            rows[i][j] = Math.min(
                rows[i - 1][j] + 1,
                rows[i][j - 1] + 1,
                rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
    return rows[a.length][b.length];
}

const normaliseName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "")
    .replace(/0/g, "o").replace(/1/g, "l").replace(/3/g, "e").replace(/5/g, "s");

// Fold common lookalike characters so discorcl / dlscord / dіscord compare equal-ish to discord
const foldDomain = (domain: string) => domain
    .replace(/rn/g, "m").replace(/cl/g, "d").replace(/vv/g, "w")
    .replace(/0/g, "o").replace(/1/g, "l").replace(/3/g, "e").replace(/5/g, "s")
    .replace(/[^a-z0-9.-]/g, "");

export function extractLinks(content: string): ScamLink[] {
    const links: ScamLink[] = [];
    for (const match of content.matchAll(/https?:\/\/[^\s<>()[\]"']+/gi)) {
        const url = match[0].replace(/[.,!?;:]+$/, "");
        try {
            links.push({ url, domain: new URL(url).hostname.toLowerCase().replace(/^www\./, ""), suspicious: false });
        } catch { /* not a real URL, ignore */ }
    }
    return links;
}

function isLegitDomain(domain: string, trusted: string[]) {
    return [...LEGIT_DOMAINS, ...trusted].some(d => domain === d || domain.endsWith(`.${d}`));
}

function lookalikeBrand(domain: string): string | null {
    const folded = foldDomain(domain);
    for (const brand of BRAND_WORDS) {
        if (folded.includes(brand)) return brand;
        for (const label of folded.split(/[.-]/))
            if (label.length >= 5 && editDistance(label, brand) <= 2) return brand;
    }
    return null;
}

const PHRASE_RULES: Array<{ pattern: RegExp; score: number; reason: string; }> = [
    { pattern: /\b(free|claim|get|gift(?:ed)?|giving away)\b[^.\n]{0,40}\b(nitro|discord nitro)\b|\bnitro\b[^.\n]{0,40}\b(free|gift|giveaway|claim)\b/i, score: 35, reason: "Offers free Nitro, a very common Discord scam" },
    { pattern: /\b(scan|scanning)\b[^.\n]{0,30}\b(qr|code)\b|\bqr code\b[^.\n]{0,40}\b(log ?in|verify|claim|free)\b/i, score: 45, reason: "Asks you to scan a QR code, which can log someone else into your account" },
    { pattern: /\b(i (?:accidentally|mistakenly) reported (?:you|your account)|your account (?:will be|is being) (?:banned|deleted|disabled|suspended)|discord (?:staff|support|moderator|admin|team)\b[^.\n]{0,60}\b(contact|message|dm|verify|appeal)\b)/i, score: 45, reason: "Sounds like the fake Discord staff / accidental report scam" },
    { pattern: /\b(send|share|give|tell) (?:me )?(?:your )?(password|token|verification code|2fa|one[- ]time code|auth(?:enticator)? code)\b/i, score: 50, reason: "Asks for a password, token or verification code. Never share those" },
    { pattern: /\b(screen ?share|share your screen|anydesk|teamviewer|remote access)\b[^.\n]{0,50}\b(verify|support|fix|help|account)\b/i, score: 35, reason: "Asks for screen sharing or remote access, often used to steal accounts" },
    { pattern: /\b(guaranteed|double your|100% profit|risk[- ]free)\b[^.\n]{0,40}\b(crypto|bitcoin|btc|eth|investment|money|returns?)\b|\b(crypto|bitcoin|investment)\b[^.\n]{0,40}\b(guaranteed|double|profit)\b/i, score: 35, reason: "Promises guaranteed crypto or investment returns" },
    { pattern: /\b(work from home|remote job|easy money|earn \$?\d+ (?:per|a) (?:day|week))\b[^.\n]{0,60}\b(telegram|whatsapp|dm me|contact|message me)\b/i, score: 30, reason: "Looks like a job scam that tries to move you off Discord" },
    { pattern: /\b(free|claim)\b[^.\n]{0,30}\b(steam (?:gift|card|game|key)|gift card|robux|v-?bucks|skins?)\b/i, score: 30, reason: "Offers free gift cards, currency or skins, a common lure" },
    { pattern: /\b(act now|limited time|expires? (?:in|soon)|only \d+ left|hurry|urgent)\b/i, score: 10, reason: "Uses urgency to rush you into clicking" },
    { pattern: /\b(verify your (?:account|identity)|account verification|confirm your (?:account|identity))\b/i, score: 20, reason: "Asks you to verify your account, which real Discord staff do not do in DMs" }
];

export function scoreMessage(input: ScamInput): ScamVerdict {
    const reasons: string[] = [];
    let score = 0;
    const add = (points: number, reason: string) => { score += points; reasons.push(reason); };

    const content = input.content ?? "";
    const links = extractLinks(content);
    const trusted = (input.trustedDomains ?? []).map(d => d.toLowerCase().trim()).filter(Boolean);

    for (const link of links) {
        if (isLegitDomain(link.domain, trusted)) continue;
        if (SHORTENERS.has(link.domain)) {
            link.suspicious = true;
            add(20, `Uses the link shortener ${link.domain}, which hides where the link really goes`);
            continue;
        }
        const brand = lookalikeBrand(link.domain);
        if (brand) {
            link.suspicious = true;
            add(45, `Links to ${link.domain}, which looks like ${brand} but is not the real site`);
        } else if (link.domain.startsWith("xn--") || link.domain.includes("xn--")) {
            link.suspicious = true;
            add(25, `Links to ${link.domain}, a punycode domain that can disguise lookalike letters`);
        }
    }

    for (const rule of PHRASE_RULES)
        if (rule.pattern.test(content)) add(rule.score, rule.reason);

    for (const name of input.attachmentNames ?? []) {
        const parts = name.toLowerCase().split(".");
        const ext = parts[parts.length - 1];
        if (parts.length > 2 && RISKY_EXTENSIONS.has(ext))
            add(45, `Attachment "${name}" hides a program behind a double extension`);
        else if (RISKY_EXTENSIONS.has(ext))
            add(25, `Attachment "${name}" is a program or script file, which can contain malware`);
    }

    const now = input.now ?? Date.now();
    const accountAge = input.accountCreatedAt ? now - input.accountCreatedAt : null;
    if (accountAge !== null && accountAge < 7 * DAY && (links.length || input.attachmentNames?.length))
        add(25, "This account was created in the last week and is already sending links or files");
    else if (accountAge !== null && accountAge < 30 * DAY && links.length)
        add(10, "This account is less than a month old and is sending links");

    if (input.isDM && !input.isFriend && !input.isBot && links.length)
        add(20, "Someone who is not your friend sent you a link in DMs");

    // Impersonation: similar name (or same avatar) to a friend, but a different account
    if (!input.isFriend && input.friends?.length) {
        const myNames = input.authorNames.map(normaliseName).filter(n => n.length >= 3);
        for (const friend of input.friends) {
            if (friend.id === input.authorId) continue;
            const sameAvatar = !!input.authorAvatar && input.authorAvatar === friend.avatar;
            const similarName = friend.names.some(name => {
                const other = normaliseName(name);
                return other.length >= 3 && myNames.some(mine => mine === other || editDistance(mine, other) <= 1);
            });
            if (similarName && sameAvatar) {
                add(50, "This account copies a friend's name and avatar but is a different account");
                break;
            }
            if (similarName && links.length) {
                add(30, "This account's name is very similar to a friend's, but it is a different account sending links");
                break;
            }
        }
    }

    const level: RiskLevel = score >= 60 ? "high" : score >= 35 ? "medium" : score >= 15 ? "low" : "none";
    return { score, level, reasons, links };
}

// Discord snowflakes encode the account creation time
export function snowflakeCreatedAt(id: string): number | undefined {
    try {
        return Number(BigInt(id) >> 22n) + 1420070400000;
    } catch {
        return undefined;
    }
}

// Fingerprint of the parts of a message that scoring looks at. Dismissals are
// stored against this, so editing a dismissed message into something else
// gets it reassessed, while unrelated updates (embeds loading) do not.
// Only the hash is stored, never the message text.
export function messageFingerprint(content: string, attachmentNames: string[] = []): string {
    const text = `${content ?? ""}\0${[...attachmentNames].sort().join("\0")}`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16);
}

export function shouldReassessDismissed(
    dismissedFingerprint: string | undefined,
    content: string,
    attachmentNames: string[] = []
): boolean {
    if (dismissedFingerprint === undefined) return false;
    return dismissedFingerprint !== messageFingerprint(content, attachmentNames);
}

// Every edited message is reassessed, not just dismissed ones, so a benign
// message edited into a high-risk scam still notifies. Unchanged content
// (embed loads, reactions) and unchanged dismissals are skipped to avoid spam.
export function shouldAssessEdit(
    lastAssessedFingerprint: string | undefined,
    dismissedFingerprint: string | undefined,
    content: string,
    attachmentNames: string[] = []
): boolean {
    const fingerprint = messageFingerprint(content, attachmentNames);
    if (dismissedFingerprint === fingerprint) return false;
    return lastAssessedFingerprint !== fingerprint;
}
